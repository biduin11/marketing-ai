"use server"

import { Prisma } from "@prisma/client"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { PLAN_LIMITS } from "@/lib/config/plans"
import { canCreateProject } from "@/lib/gates"
import { lockUserForWrite } from "@/lib/services/user-write-lock"
import { getUsageThisMonth } from "@/lib/services/usage.service"
import { computeInputHash } from "@/lib/services/hash"
import {
  fieldKeySchema, fieldSchemas, inputSchema, questionSchema, schemaVersion, unknownField, withItemMetadata,
  type Field,
} from "@/lib/business-research/profile"
import {
  evidenceForFields, existingProfile, fieldsForApply, generateProfile, initialProfile, json, packProfile,
  readProfile, readResearchSources, researchSources,
} from "@/lib/business-research/service"
import { setActiveProject } from "./active-project"

const idSchema = z.string().min(1).max(100)
const revisionSchema = z.number().int().nonnegative()
const errorResult = (message: string) => ({ ok: false as const, message })
const done = { ok: true as const }
const runLease = 8 * 60_000
const dailyRuns = 8

async function owner() {
  return (await auth())?.user?.id
}

function refresh() {
  revalidatePath("/business-research")
}

export async function saveResearchInputs(projectId: string | null, revision: number, raw: unknown) {
  const userId = await owner()
  const input = inputSchema.safeParse(raw)
  if (!userId || !input.success || !revisionSchema.safeParse(revision).success ||
      (projectId !== null && !idSchema.safeParse(projectId).success)) return errorResult("Проверьте вводные и ссылки HTTPS.")
  const project = projectId ? await prisma.project.findFirst({ where: { id: projectId, userId } }) : null
  if (projectId && !project) {
    return errorResult("Проект не найден.")
  }
  const scope = projectId ?? "new"
  const where = { userId_scope: { userId, scope } }
  const draft = await prisma.businessResearchDraft.findUnique({ where })
  if ((draft?.revision ?? 0) !== revision) return errorResult("Черновик уже изменился. Обновите страницу.")
  if (draft && !draft.appliedAt && computeInputHash(draft.input) === computeInputHash(input.data)) return done
  const previous = inputSchema.safeParse(draft?.input)
  const sameCompany = previous.success && previous.data.name === input.data.name &&
    previous.data.region === input.data.region && previous.data.activity === input.data.activity
  const profile = initialProfile(input.data, sameCompany && !draft?.appliedAt ? readProfile(draft?.profile) : existingProfile(project))
  if (sameCompany) {
    for (const [key, field] of Object.entries(profile) as [keyof typeof profile, Field][]) {
      if (field.confirmation === "pending") profile[key] = unknownField(new Date().toISOString())
    }
  }
  const previousSources = readResearchSources(draft?.sources)
  const data = {
    input: json(input.data), profile: packProfile(profile), revision: { increment: 1 },
    sources: json({ retained: evidenceForFields(profile, [...previousSources.current, ...previousSources.retained]) }),
    questions: Prisma.DbNull, searchStatus: null, appliedAt: null,
    projectVersion: draft && !draft.appliedAt ? draft.projectVersion : project?.updatedAt,
  }
  if (draft) {
    const saved = await prisma.businessResearchDraft.updateMany({ where: { id: draft.id, userId, revision }, data })
    if (!saved.count) return errorResult("Черновик уже изменился. Обновите страницу.")
  } else {
    try {
      await prisma.businessResearchDraft.create({
        data: { userId, projectId, scope, revision: 1, input: data.input, profile: data.profile, sources: data.sources, projectVersion: project?.updatedAt },
      })
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error
      return errorResult("Черновик уже создан. Обновите страницу.")
    }
  }
  refresh()
  return done
}

export async function runBusinessResearch(draftId: string, revision: number, requestId: string, skipSearch = false) {
  const userId = await owner()
  if (!userId || !idSchema.safeParse(draftId).success || !revisionSchema.safeParse(revision).success ||
      !z.uuid().safeParse(requestId).success || typeof skipSearch !== "boolean") return errorResult("Некорректный запрос.")
  const prepared = await prisma.$transaction(async (tx) => {
    await lockUserForWrite(tx, userId)
    const sameRequest = await tx.businessResearchRun.findUnique({ where: { userId_requestId: { userId, requestId } } })
    if (sameRequest) {
      return sameRequest.draftId === draftId && sameRequest.status !== "FAILED"
        ? { cached: true }
        : { error: "Запустите новую попытку из черновика." }
    }
    const draft = await tx.businessResearchDraft.findFirst({ where: { id: draftId, userId, revision, appliedAt: null } })
    const input = inputSchema.safeParse(draft?.input)
    if (!draft || !input.success) return { error: "Обновите черновик и проверьте вводные." }
    const now = new Date()
    const usage = await getUsageThisMonth(userId, tx, true)
    const web = PLAN_LIMITS[usage.planName].webSearch && !skipSearch
    const inputHash = computeInputHash({ input: input.data, web, plan: usage.planName, version: schemaVersion })
    const active = await tx.businessResearchRun.findFirst({
      where: { draftId, userId, status: "RUNNING", expiresAt: { gt: now } },
      select: { id: true },
    })
    if (active) return { cached: true }
    const latest = await tx.businessResearchRun.findFirst({
      where: { draftId, userId, status: "SUCCEEDED" }, orderBy: { createdAt: "desc" }, select: { inputHash: true, createdAt: true },
    })
    const reuseFor = draft.searchStatus === "no_match" ? 6 * 3600_000 : 7 * 86400_000
    const fresh = !web || (latest && now.getTime() - latest.createdAt.getTime() < reuseFor)
    if (fresh && latest?.inputHash === inputHash && draft.searchStatus &&
        !["ambiguous", "unavailable", "generation_failed", "generating", "partial"].includes(draft.searchStatus)) {
      return { cached: true }
    }
    if (usage.generationsUsed >= usage.generationsLimit) return { error: "Месячный лимит генераций исчерпан." }
    const attempts = await tx.businessResearchRun.count({ where: { userId, createdAt: { gte: new Date(now.getTime() - 86400_000) } } })
    if (attempts >= dailyRuns) return { error: "Достигнут лимит попыток исследования за 24 часа." }
    await tx.businessResearchRun.updateMany({
      where: { draftId, userId, status: "RUNNING", expiresAt: { lte: now } }, data: { status: "FAILED" },
    })
    const run = await tx.businessResearchRun.create({
      data: { draftId, userId, requestId, inputHash, status: "RUNNING", expiresAt: new Date(now.getTime() + runLease) },
    })
    return { run, input: input.data, draft, plan: usage.planName, web, sameInputs: latest?.inputHash === inputHash }
  })
  if ("error" in prepared) return errorResult(prepared.error ?? "Не удалось начать исследование.")
  if (!("run" in prepared) || !prepared.run) return done

  const { run, input, draft, plan, web, sameInputs } = prepared
  try {
    const research = await researchSources(userId, input, web)
    const previousSources = readResearchSources(draft.sources)
    if (research.status === "ambiguous") {
      await prisma.$transaction(async (tx) => {
        await tx.businessResearchRun.updateMany({ where: { id: run.id, status: "RUNNING" }, data: { status: "FAILED" } })
        await tx.businessResearchDraft.updateMany({
          where: { id: draftId, userId, revision },
          data: { searchStatus: "ambiguous", sources: json({ ...previousSources, candidates: research.candidates }), revision: { increment: 1 } },
        })
      })
      refresh()
      return done
    }
    const sourceContent = (sources: typeof previousSources.current) => sources.map(({ url, kind, excerpt }) => ({ url, kind, excerpt }))
    if (sameInputs && draft.searchStatus && !["ambiguous", "generating", "generation_failed"].includes(draft.searchStatus) &&
        computeInputHash(sourceContent(previousSources.current)) === computeInputHash(sourceContent(research.sources))) {
      await prisma.$transaction([
        prisma.businessResearchRun.updateMany({ where: { id: run.id, status: "RUNNING" }, data: { status: "FAILED" } }),
        prisma.businessResearchDraft.updateMany({ where: { id: draftId, userId, revision }, data: { searchStatus: research.status } }),
      ])
      refresh()
      return done
    }
    // Persist search progress before starting the AI request.
    const searchSaved = await prisma.businessResearchDraft.updateMany({
      where: { id: draftId, userId, revision },
      data: { searchStatus: "generating" },
    })
    if (!searchSaved.count) throw new Error("Draft revision changed during search")
    const result = await generateProfile(input, research.sources, plan, readProfile(draft.profile))
    await prisma.$transaction(async (tx) => {
      await lockUserForWrite(tx, userId)
      const claimed = await tx.businessResearchRun.updateMany({
        where: { id: run.id, status: "RUNNING", expiresAt: { gt: new Date() } },
        data: { status: "SUCCEEDED", model: result.model },
      })
      if (!claimed.count) throw new Error("Research lease expired")
      const saved = await tx.businessResearchDraft.updateMany({
        where: { id: draftId, userId, revision, appliedAt: null },
        data: {
          profile: packProfile(result.fields), questions: json(result.questions),
          sources: json({
            current: research.sources,
            retained: evidenceForFields(result.fields, [...previousSources.current, ...previousSources.retained])
              .filter(({ id }) => !research.sources.some((source) => source.id === id)),
          }), searchStatus: skipSearch ? "skipped" : research.status, revision: { increment: 1 },
        },
      })
      if (!saved.count) throw new Error("Draft revision changed")
      if (draft.projectId) {
        const artifact = await tx.aiArtifact.create({
          data: { projectId: draft.projectId, type: "BUSINESS_RESEARCH", model: result.model, inputHash: run.inputHash,
            payload: json({ draftId, schemaVersion }), },
        })
        await tx.businessResearchRun.update({ where: { id: run.id }, data: { artifactId: artifact.id } })
      }
    })
    refresh()
    return done
  } catch {
    await prisma.$transaction([
      prisma.businessResearchRun.updateMany({ where: { id: run.id, status: "RUNNING" }, data: { status: "FAILED" } }),
      prisma.businessResearchDraft.updateMany({
        where: { id: draftId, userId, revision, searchStatus: "generating" }, data: { searchStatus: "generation_failed" },
      }),
    ])
    refresh()
    return errorResult("Не удалось получить корректный ответ ИИ. Вводные сохранены. Можно повторить или заполнить черновик вручную.")
  }
}

export async function saveResearchField(draftId: string, revision: number, raw: unknown) {
  const userId = await owner()
  const parsed = z.strictObject({
    key: fieldKeySchema, mode: z.enum(["confirm", "edit", "unknown"]), value: z.unknown().optional(),
  }).safeParse(raw)
  if (!userId || !parsed.success || !idSchema.safeParse(draftId).success ||
      !revisionSchema.safeParse(revision).success) return errorResult("Проверьте значение.")
  const draft = await prisma.businessResearchDraft.findFirst({ where: { id: draftId, userId, revision, appliedAt: null } })
  if (!draft) return errorResult("Обновите черновик.")
  const fields = readProfile(draft.profile)
  const { key, mode, value } = parsed.data
  const now = new Date().toISOString()
  if (mode === "unknown") {
    if (key === "name") return errorResult("Название обязательно.")
    fields[key] = { ...unknownField(now), confirmation: "unknown" }
  } else {
    const field = fields[key]
    const checked = fieldSchemas[key].safeParse(mode === "edit" ? value : field.value)
    if (!checked.success) return errorResult("Значение не соответствует полю.")
    fields[key] = withItemMetadata(key, mode === "confirm"
      ? { ...field, confirmation: "confirmed", updatedAt: now }
      : { value: checked.data, status: "FACT", sourceIds: ["user"], confidence: 1, confirmation: "confirmed", updatedAt: now }, field)
  }
  const questions = z.array(questionSchema).catch([]).parse(draft.questions)
  const saved = await prisma.businessResearchDraft.updateMany({
    where: { id: draftId, userId, revision, appliedAt: null },
    data: { profile: packProfile(fields), questions: json(questions.filter((question) => question.key !== key)), revision: { increment: 1 } },
  })
  if (!saved.count) return errorResult("Черновик уже изменился. Обновите страницу.")
  refresh()
  return done
}

export async function applyResearchProfile(draftId: string, revision: number, projectVersion: string | null) {
  const userId = await owner()
  if (!userId || !idSchema.safeParse(draftId).success || !revisionSchema.safeParse(revision).success ||
      (projectVersion !== null && !z.iso.datetime().safeParse(projectVersion).success)) return errorResult("Некорректный запрос.")
  const result = await prisma.$transaction(async (tx) => {
    await lockUserForWrite(tx, userId)
    const draft = await tx.businessResearchDraft.findFirst({ where: { id: draftId, userId } })
    if (draft?.appliedAt && draft.projectId) return { projectId: draft.projectId }
    if (!draft || draft.revision !== revision) return { error: "Обновите черновик." }
    const running = await tx.businessResearchRun.count({
      where: { draftId, userId, status: "RUNNING", expiresAt: { gt: new Date() } },
    })
    if (running) return { error: "Подождите окончания исследования." }
    const current = draft.projectId ? await tx.project.findFirst({ where: { id: draft.projectId, userId } }) : null
    if (draft.projectId && (!current || current.updatedAt.toISOString() !== projectVersion)) {
      return { error: "Анкета изменилась в другой вкладке. Сверьте её с черновиком перед сохранением." }
    }
    const { name, ...patch } = fieldsForApply(readProfile(draft.profile), current)
    let projectId = current?.id
    if (current) {
      const updated = await tx.project.updateMany({
        where: { id: current.id, userId, updatedAt: current.updatedAt },
        data: { ...patch, name, status: "ACTIVE" },
      })
      if (!updated.count) return { error: "Анкета изменилась. Обновите страницу." }
    } else {
      if (!name) return { error: "Укажите название компании." }
      const gate = await canCreateProject(userId, tx)
      if (!gate.allowed) return { error: gate.reason ?? "Лимит проектов исчерпан." }
      const project = await tx.project.create({
        data: { ...patch, name, userId, status: "ACTIVE" } as Prisma.ProjectUncheckedCreateInput,
      })
      projectId = project.id
    }
    if (!projectId) throw new Error("Missing project after applying research")
    const saved = await tx.businessResearchDraft.updateMany({
      where: { id: draft.id, userId, revision, appliedAt: null },
      data: { projectId, scope: projectId, appliedAt: new Date(), revision: { increment: 1 } },
    })
    if (!saved.count) throw new Error("Draft changed while applying")
    const runs = await tx.businessResearchRun.findMany({ where: { draftId, userId, status: "SUCCEEDED", artifactId: null } })
    for (const run of runs) {
      const artifact = await tx.aiArtifact.create({
        data: { projectId, type: "BUSINESS_RESEARCH", model: run.model ?? "unknown",
          inputHash: run.inputHash, payload: json({ draftId, schemaVersion }) },
      })
      await tx.businessResearchRun.update({ where: { id: run.id }, data: { artifactId: artifact.id } })
    }
    return { projectId }
  })
  if (!result.projectId) return errorResult(result.error ?? "Не удалось сохранить анкету.")
  await setActiveProject(result.projectId)
  revalidatePath("/", "layout")
  return { ...done, projectId: result.projectId }
}

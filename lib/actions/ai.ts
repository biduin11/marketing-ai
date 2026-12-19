"use server"

import { reputationInputSchema } from "@/lib/ai/schemas/reputation"

import { revalidatePath } from "next/cache"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { generateCompanyAnalysis } from "@/lib/services/company.service"
import { generateStrategy } from "@/lib/services/strategy.service"
import {
  generateAudienceSegments,
  generateBuyerPersona,
  generateJtbd,
} from "@/lib/services/audience.service"
import { generateCompetitorAnalysis } from "@/lib/services/competitor.service"
import { generateOffer } from "@/lib/services/offer.service"
import { generateCjm } from "@/lib/services/cjm.service"
import { generateContentPlan } from "@/lib/services/contentPlan.service"
import { generateExecutiveReport } from "@/lib/services/report.service"
import { generateDirectorAnalysis } from "@/lib/services/director.service"
import { generateReputationSnapshot } from "@/lib/services/reputation.service"
import { generateMarketAnalysis } from "@/lib/services/market.service"
import { generateProductAnalysis } from "@/lib/services/product.service"
import { listMetrics } from "@/lib/actions/metrics"
import { filterByRange } from "@/lib/services/analytics.service"
import { horizonInputSchema } from "@/lib/validations/ai"
import { canGenerateAi } from "@/lib/gates"
import { z } from "zod"
import type { Horizon } from "@/lib/ai/schemas/strategy"
import type { AITask } from "@/lib/ai/models"
import type { PlanName } from "@/lib/config/plans"
import { routeAI } from "@/lib/ai/router"
import { periodComparisonCommentSchema } from "@/lib/ai/schemas/periodComparison"
import { periodComparisonSystem, buildPeriodComparisonPrompt } from "@/lib/ai/prompts/periodComparison"

const reportInputSchema = z.object({
  type: z.enum(["REPORT_WEEKLY", "REPORT_MONTHLY", "REPORT_QUARTERLY"]),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  period: z.string().min(1),
})

type ActionResult =
  | { success: true }
  | { success: false; error: string }

type AiGate =
  | { success: false; error: string }
  | { success: true; plan: PlanName }

async function ownedProject(projectId: string) {
  const session = await auth()
  if (!session?.user?.id) return null
  return prisma.project.findFirst({
    where: { id: projectId, userId: session.user.id },
  })
}

async function checkAiGate(userId: string, task?: AITask): Promise<AiGate> {
  const gate = await canGenerateAi(userId, task)
  if (!gate.allowed) {
    return { success: false, error: gate.reason ?? "Лимит генераций исчерпан" }
  }
  return { success: true, plan: gate.plan }
}

export async function runCompanyAnalysis(
  projectId: string,
  force = false
): Promise<ActionResult> {
  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId)
  if (!gate.success) return gate

  try {
    await generateCompanyAnalysis(project, gate.plan, { force })
    revalidatePath("/company")
    return { success: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось сгенерировать анализ"
    return { success: false, error: message }
  }
}

export async function runStrategy(
  projectId: string,
  horizon: Horizon,
  force = false
): Promise<ActionResult> {
  const parsedHorizon = horizonInputSchema.safeParse(horizon)
  if (!parsedHorizon.success) {
    return { success: false, error: "Неверный горизонт планирования" }
  }

  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId)
  if (!gate.success) return gate

  try {
    await generateStrategy(project, gate.plan, parsedHorizon.data, { force })
    revalidatePath("/strategy")
    return { success: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось сгенерировать стратегию"
    return { success: false, error: message }
  }
}

export async function runAudienceSegments(
  projectId: string,
  force = false
): Promise<ActionResult> {
  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId)
  if (!gate.success) return gate

  try {
    await generateAudienceSegments(project, gate.plan, { force })
    revalidatePath("/audience")
    return { success: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось сгенерировать сегменты"
    return { success: false, error: message }
  }
}

export async function runBuyerPersona(
  projectId: string,
  force = false
): Promise<ActionResult> {
  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId)
  if (!gate.success) return gate

  try {
    await generateBuyerPersona(project, gate.plan, { force })
    revalidatePath("/audience")
    return { success: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось сгенерировать персоны"
    return { success: false, error: message }
  }
}

export async function runJtbd(
  projectId: string,
  force = false
): Promise<ActionResult> {
  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId)
  if (!gate.success) return gate

  try {
    await generateJtbd(project, gate.plan, { force })
    revalidatePath("/audience")
    return { success: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось сгенерировать JTBD"
    return { success: false, error: message }
  }
}

export async function runCompetitorAnalysis(
  projectId: string,
  force = false
): Promise<ActionResult> {
  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId, "COMPETITORS")
  if (!gate.success) return gate

  try {
    await generateCompetitorAnalysis(project, gate.plan, { force })
    revalidatePath("/competitors")
    return { success: true }
  } catch (error) {
    console.error("runCompetitorAnalysis error:", error instanceof Error ? error.stack : error)
    const message =
      error instanceof Error ? error.message : "Не удалось сгенерировать анализ конкурентов"
    return { success: false, error: message }
  }
}

export async function runMarketAnalysis(
  projectId: string,
  force = false
): Promise<ActionResult> {
  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId, "MARKET")
  if (!gate.success) return gate

  try {
    await generateMarketAnalysis(project, gate.plan, { force })
    revalidatePath("/company")
    return { success: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось сгенерировать анализ рынка"
    return { success: false, error: message }
  }
}

export async function runProductAnalysis(
  projectId: string,
  force = false
): Promise<ActionResult> {
  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId)
  if (!gate.success) return gate

  try {
    await generateProductAnalysis(project, gate.plan, { force })
    revalidatePath("/company")
    return { success: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось сгенерировать анализ продуктов"
    return { success: false, error: message }
  }
}

export async function runOffer(
  projectId: string,
  force = false
): Promise<ActionResult> {
  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId)
  if (!gate.success) return gate

  try {
    await generateOffer(project, gate.plan, { force })
    revalidatePath("/offers")
    return { success: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось сгенерировать офферы"
    return { success: false, error: message }
  }
}

export async function runCjm(
  projectId: string,
  force = false
): Promise<ActionResult> {
  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId)
  if (!gate.success) return gate

  try {
    await generateCjm(project, gate.plan, { force })
    revalidatePath("/journey")
    return { success: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось сгенерировать CJM"
    return { success: false, error: message }
  }
}

export async function runContentPlan(
  projectId: string,
  force = false
): Promise<ActionResult> {
  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId)
  if (!gate.success) return gate

  try {
    await generateContentPlan(project, gate.plan, { force })
    revalidatePath("/content")
    return { success: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось сгенерировать контент-план"
    return { success: false, error: message }
  }
}

export async function runReport(
  projectId: string,
  raw: unknown,
  force = false
): Promise<ActionResult> {
  const parsed = reportInputSchema.safeParse(raw)
  if (!parsed.success) {
    return { success: false, error: "Неверные параметры отчёта" }
  }

  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId)
  if (!gate.success) return gate

  try {
    const allMetrics = await listMetrics(projectId)
    const from = new Date(parsed.data.from)
    const to = new Date(parsed.data.to)
    const metrics = filterByRange(allMetrics, from, to)

    await generateExecutiveReport(
      project,
      gate.plan,
      parsed.data.type,
      metrics,
      parsed.data.period,
      { force }
    )
    revalidatePath("/reports")
    return { success: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось сгенерировать отчёт"
    return { success: false, error: message }
  }
}

export async function runDirectorAnalysis(
  projectId: string,
  force = false
): Promise<ActionResult> {
  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId)
  if (!gate.success) return gate

  try {
    const metrics = await listMetrics(projectId)
    await generateDirectorAnalysis(project, gate.plan, metrics, { force })
    revalidatePath("/")
    revalidatePath("/director")
    return { success: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось запустить AI Директора"
    return { success: false, error: message }
  }
}

export async function runReputationAnalysis(
  projectId: string,
  input: unknown = { mode: "web" }
): Promise<ActionResult> {
  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const parsed = reputationInputSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, error: "Добавьте текст отзывов объёмом до 30 000 символов." }
  }

  const gate = await checkAiGate(project.userId, "REPUTATION")
  if (!gate.success) return gate

  try {
    await generateReputationSnapshot(project, gate.plan, parsed.data)
    revalidatePath("/reputation")
    return { success: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось проанализировать репутацию"
    return { success: false, error: message }
  }
}

const periodComparisonMetricsSchema = z.object({
  spend: z.number(),
  revenue: z.number(),
  leads: z.number(),
  clicks: z.number(),
  impressions: z.number(),
  roi: z.number().nullable(),
  cac: z.number().nullable(),
  cpl: z.number(),
})

const periodCommentInputSchema = z.object({
  periodLabel: z.string().min(1),
  current: periodComparisonMetricsSchema,
  previous: periodComparisonMetricsSchema,
})

type PeriodCommentResult =
  | { success: true; comment: string }
  | { success: false; error: string }

export async function generatePeriodComment(
  projectId: string,
  raw: unknown
): Promise<PeriodCommentResult> {
  const parsed = periodCommentInputSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: "Неверные данные для анализа" }

  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await checkAiGate(project.userId)
  if (!gate.success) return gate

  try {
    const result = await routeAI({
    userId: project.userId,
    projectId: project.id,
      task: "PERIOD_COMPARISON",
      plan: gate.plan,
      system: periodComparisonSystem,
      prompt: buildPeriodComparisonPrompt(parsed.data),
      schema: periodComparisonCommentSchema,
      maxTokens: 500,
    })
    return { success: true, comment: result.data.comment }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось получить AI-комментарий"
    return { success: false, error: message }
  }
}

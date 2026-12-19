import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { fieldKeys } from "../lib/business-research/profile"
import { PLAN_LIMITS } from "../lib/config/plans"

const mocks = vi.hoisted(() => ({ userId: "", routeAI: vi.fn() }))
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: mocks.userId } }) }))
vi.mock("@/lib/ai/router", () => ({ routeAI: mocks.routeAI }))
vi.mock("@/lib/actions/active-project", () => ({ setActiveProject: async () => {} }))
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))

const input = { name: "Парус", region: "Казань", activity: "Стоматология", goal: "Рост заявок", website: "", links: [] }
const ai = () => ({
  model: "fixture",
  data: {
    fields: Object.fromEntries(fieldKeys.map((key) => [key, { value: null, status: "UNKNOWN", confidence: 0, sourceIds: [] }])),
    questions: [],
  },
})

// Use a migrated disposable PostgreSQL database selected explicitly for this suite.
describe.skipIf(!process.env.BUSINESS_RESEARCH_TEST_DATABASE_URL)("business research with PostgreSQL", () => {
  let db: typeof import("../lib/prisma").prisma
  let actions: typeof import("../lib/actions/business-research")
  let usage: typeof import("../lib/services/usage.service").getUsageThisMonth
  const users: string[] = []

  async function user() {
    const row = await db.user.create({ data: { email: `${randomUUID()}@example.com`, passwordHash: "fixture" } })
    users.push(row.id)
    mocks.userId = row.id
    return row.id
  }

  async function seedUsedSlots(userId: string, projectId: string, count: number) {
    await db.aiUsageAttempt.createMany({ data: Array.from({ length: count }, () => ({
      userId, projectId, requestId: randomUUID(), task: "COMPANY_ANALYSIS", plan: "FREE",
      provider: "fixture", model: "fixture", status: "SUCCESS",
    })) })
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.BUSINESS_RESEARCH_TEST_DATABASE_URL
    ;({ prisma: db } = await import("../lib/prisma"))
    actions = await import("../lib/actions/business-research")
    ;({ getUsageThisMonth: usage } = await import("../lib/services/usage.service"))
  })

  afterAll(async () => {
    if (!db) return
    await db.aiUsageAttempt.deleteMany({ where: { userId: { in: users } } })
    await db.user.deleteMany({ where: { id: { in: users } } })
    await db.$disconnect()
  })

  it("writes one generation for concurrent and repeated runs, applies it once, and rejects another owner", async () => {
    const owner = await user()
    mocks.routeAI.mockReset().mockResolvedValue(ai())
    expect(await actions.saveResearchInputs(null, 0, input)).toMatchObject({ ok: true })
    const draft = await db.businessResearchDraft.findFirstOrThrow({ where: { userId: owner } })
    const requestId = randomUUID()
    await Promise.all([
      actions.runBusinessResearch(draft.id, draft.revision, requestId),
      actions.runBusinessResearch(draft.id, draft.revision, randomUUID()),
    ])
    expect(mocks.routeAI).toHaveBeenCalledTimes(1)
    expect(await actions.runBusinessResearch(draft.id, draft.revision, requestId)).toMatchObject({ ok: true })
    expect((await usage(owner)).generationsUsed).toBe(1)

    const result = await db.businessResearchDraft.findUniqueOrThrow({ where: { id: draft.id } })
    await user()
    expect(await actions.saveResearchField(draft.id, result.revision, { key: "avgCheck", mode: "edit", value: 2500 }))
      .toMatchObject({ ok: false })
    expect(await actions.applyResearchProfile(draft.id, result.revision, null)).toMatchObject({ ok: false })

    mocks.userId = owner
    expect(await actions.saveResearchField(draft.id, result.revision, { key: "avgCheck", mode: "edit", value: 2500 }))
      .toMatchObject({ ok: true })
    const next = await db.businessResearchDraft.findUniqueOrThrow({ where: { id: draft.id } })
    const applied = await actions.applyResearchProfile(draft.id, next.revision, null)
    expect(applied).toMatchObject({ ok: true })
    expect(await actions.applyResearchProfile(draft.id, next.revision, null)).toEqual(applied)
    expect(await db.project.findFirstOrThrow({ where: { userId: owner } })).toMatchObject({
      name: input.name, niche: input.activity, industry: input.activity, avgCheck: 2500, status: "ACTIVE",
    })
    expect(await db.aiArtifact.count({ where: { project: { userId: owner }, type: "BUSINESS_RESEARCH" } })).toBe(1)
    expect((await usage(owner)).generationsUsed).toBe(1)
  })

  it("releases a reservation after invalid AI output and leaves the saved profile and quota intact", async () => {
    const owner = await user()
    mocks.routeAI.mockReset().mockResolvedValue({ model: "fixture", data: { fields: {}, questions: [] } })
    await actions.saveResearchInputs(null, 0, input)
    const draft = await db.businessResearchDraft.findFirstOrThrow({ where: { userId: owner } })
    expect(await actions.runBusinessResearch(draft.id, draft.revision, randomUUID())).toMatchObject({ ok: false })
    const saved = await db.businessResearchDraft.findUniqueOrThrow({ where: { id: draft.id } })
    expect(saved.profile).toEqual(draft.profile)
    expect(saved.searchStatus).toBe("generation_failed")
    expect((await usage(owner, undefined, true)).generationsUsed).toBe(0)
  })

  it("uses the current plan quota and performs no AI request once Free is exhausted", async () => {
    const owner = await user()
    mocks.routeAI.mockReset()
    const project = await db.project.create({ data: { name: "Пример", userId: owner } })
    await seedUsedSlots(owner, project.id, PLAN_LIMITS.FREE.maxGenerationsPerMonth)
    await actions.saveResearchInputs(project.id, 0, input)
    const draft = await db.businessResearchDraft.findFirstOrThrow({ where: { userId: owner } })
    expect(await actions.runBusinessResearch(draft.id, draft.revision, randomUUID()))
      .toEqual({ ok: false, message: "Месячный лимит генераций исчерпан." })
    expect(mocks.routeAI).not.toHaveBeenCalled()
  })

  it("reserves the last Free generation across different drafts", async () => {
    const owner = await user()
    mocks.routeAI.mockReset().mockResolvedValue(ai())
    const project = await db.project.create({ data: { name: "Первый проект", userId: owner } })
    await seedUsedSlots(owner, project.id, PLAN_LIMITS.FREE.maxGenerationsPerMonth - 1)
    await actions.saveResearchInputs(project.id, 0, input)
    await actions.saveResearchInputs(null, 0, { ...input, name: "Новый проект" })
    const drafts = await db.businessResearchDraft.findMany({ where: { userId: owner } })
    const results = await Promise.all(drafts.map((draft) =>
      actions.runBusinessResearch(draft.id, draft.revision, randomUUID()),
    ))
    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect(mocks.routeAI).toHaveBeenCalledTimes(1)
    expect((await usage(owner)).generationsUsed).toBe(PLAN_LIMITS.FREE.maxGenerationsPerMonth)
  })

  it("preserves known project data and refuses stale project updates", async () => {
    const owner = await user()
    mocks.routeAI.mockReset().mockResolvedValue(ai())
    const project = await db.project.create({ data: { name: input.name, userId: owner, avgCheck: 5000 } })
    await actions.saveResearchInputs(project.id, 0, input)
    const draft = await db.businessResearchDraft.findFirstOrThrow({ where: { userId: owner } })
    expect(await actions.runBusinessResearch(draft.id, draft.revision, randomUUID())).toMatchObject({ ok: true })
    const saved = await db.businessResearchDraft.findUniqueOrThrow({ where: { id: draft.id } })
    expect(saved.profile).toMatchObject({ fields: { avgCheck: { value: 5000, sourceIds: ["project"] } } })
    expect(saved.questions).not.toContainEqual(expect.objectContaining({ key: "avgCheck" }))
    const changed = await db.project.update({
      where: { id: project.id }, data: { avgCheck: 6000, updatedAt: new Date(project.updatedAt.getTime() + 1000) },
    })
    expect(await actions.applyResearchProfile(draft.id, saved.revision, project.updatedAt.toISOString())).toMatchObject({ ok: false })
    expect(await actions.applyResearchProfile(draft.id, saved.revision, changed.updatedAt.toISOString())).toMatchObject({ ok: true })
    expect((await db.project.findUniqueOrThrow({ where: { id: project.id } })).avgCheck).toBe(6000)
  })

  it("falls back to the inputs when Yandex is unavailable and does not repeat the same paid AI generation", async () => {
    const owner = await user()
    await db.user.update({ where: { id: owner }, data: { plan: "PRO" } })
    mocks.routeAI.mockReset().mockResolvedValue(ai())
    vi.stubEnv("YANDEX_SEARCH_API_KEY", "fixture")
    vi.stubEnv("YANDEX_SEARCH_FOLDER_ID", "fixture")
    const fetch = vi.fn(async () => new Response(null, { status: 503 }))
    vi.stubGlobal("fetch", fetch)
    try {
      await actions.saveResearchInputs(null, 0, input)
      const draft = await db.businessResearchDraft.findFirstOrThrow({ where: { userId: owner } })
      expect(await actions.runBusinessResearch(draft.id, draft.revision, randomUUID())).toMatchObject({ ok: true })
      const saved = await db.businessResearchDraft.findUniqueOrThrow({ where: { id: draft.id } })
      expect(saved.searchStatus).toBe("unavailable")
      expect(await actions.runBusinessResearch(saved.id, saved.revision, randomUUID())).toMatchObject({ ok: true })
      expect(fetch).toHaveBeenCalledTimes(3)
      expect(mocks.routeAI).toHaveBeenCalledTimes(1)
      expect((await usage(owner)).generationsUsed).toBe(1)
    } finally {
      vi.unstubAllEnvs()
      vi.unstubAllGlobals()
    }
  })
})

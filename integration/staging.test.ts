import { randomUUID, createHmac } from "node:crypto"
import { beforeAll, afterAll, describe, it, expect, vi } from "vitest"
import type { PrismaClient, Plan } from "@prisma/client"

const expectedBranch = "br-polished-glitter-ahoubz8u"
const expectedProject = "patient-mountain-41358828"
const expectedHost = "ep-fragrant-water-ahe6apud.c-3.us-east-1.aws.neon.tech"
const prefix = "integration-" + randomUUID()
const secret = randomUUID()
let db: PrismaClient
let verified = false
let track: typeof import("@/lib/ai/usage-context").trackAiAttempt
let capture: typeof import("@/lib/ai/usage-context").captureProviderUsage
let quotaError: typeof import("@/lib/ai/usage-context").AiQuotaError
let count: typeof import("@/lib/services/usage.service").countMonthlyGenerations
let reserve: typeof import("@/lib/security/auth-rate-limit").reserveAuthAttempt
let settle: typeof import("@/lib/services/payment-settlement.service").settlePayment
const userIds: string[] = []
const rateKeys: string[] = []

beforeAll(async () => {
  const url = process.env.STAGING_DATABASE_URL
  const ephemeral = process.env.RUN_EPHEMERAL_INTEGRATION === "1"
  if (!url || process.env.RUN_STAGING_INTEGRATION !== "1") throw new Error("Explicit staging opt-in and STAGING_DATABASE_URL are required")
  const parsed = new URL(url)
  if (ephemeral) {
    // Only the disposable PostgreSQL service on the GitHub-hosted CI runner.
    if (process.env.GITHUB_ACTIONS !== "true" || url !== "postgresql://ci:ci@127.0.0.1:5432/marketing_ci") {
      throw new Error("Refusing non-ephemeral CI connection")
    }
  } else {
    if (parsed.hostname !== expectedHost && parsed.hostname !== expectedHost.replace(".c-", "-pooler.c-")) throw new Error("Refusing non-staging database hostname")
    parsed.searchParams.set("sslmode", "verify-full")
    parsed.searchParams.delete("uselibpqcompat")
  }
  vi.stubEnv("DATABASE_URL", parsed.toString())
  vi.stubEnv("AUTH_SECRET", secret)
  vi.stubEnv("VERCEL", "0")
  const { prisma } = await import("@/lib/prisma")
  db = prisma
  const rows = await db.$queryRaw<{ branch: string | null; project: string | null; database: string }[]>`SELECT current_setting('neon.branch_id', true) AS branch, current_setting('neon.project_id', true) AS project, current_database() AS database`
  if (ephemeral) {
    if (rows[0]?.database !== "marketing_ci" || rows[0]?.branch || rows[0]?.project) throw new Error("Refusing non-ephemeral database")
  } else if (rows[0]?.branch !== expectedBranch || rows[0]?.project !== expectedProject) {
    throw new Error("Refusing to write to non-staging branch")
  }
  verified = true
  const usage = await import("@/lib/ai/usage-context")
  track = usage.trackAiAttempt
  capture = usage.captureProviderUsage
  quotaError = usage.AiQuotaError
  count = (await import("@/lib/services/usage.service")).countMonthlyGenerations
  reserve = (await import("@/lib/security/auth-rate-limit")).reserveAuthAttempt
  settle = (await import("@/lib/services/payment-settlement.service")).settlePayment
})

afterAll(async () => {
  try {
    if (verified) {
      await db.$transaction(async tx => {
        await tx.aiUsageAttempt.deleteMany({ where: { userId: { in: userIds } } })
        await tx.user.deleteMany({ where: { id: { in: userIds } } })
        for (const key of rateKeys) await tx.$executeRaw`DELETE FROM "AuthRateLimit" WHERE "key" = ${key}`
      }, { maxWait: 30000, timeout: 60000 })
    }
  } finally {
    await db?.$disconnect()
    vi.unstubAllEnvs()
  }
})

async function fixture(plan: Plan) {
  const id = prefix + "-" + randomUUID()
  userIds.push(id)
  const user = await db.user.create({ data: { id, email: id + "@example.invalid", passwordHash: "synthetic-not-a-password", plan } })
  const project = await db.project.create({ data: { userId: id, name: "Synthetic integration" } })
  return { user, project }
}

function attempt(userId: string, projectId: string, plan: Plan, requestId = randomUUID() as string, isFallback = false) {
  return { userId, projectId, plan, requestId, isFallback, task: "TEST", provider: "test", model: "test" }
}

describe("staging database integration", () => {
  it.each([["FREE", 5], ["PRO", 30]] as const)("enforces %s quota under concurrent requests", async (plan, limit) => {
    const { user, project } = await fixture(plan)
    const run = vi.fn(async () => { capture("test", 100, 50); return "ok" })
    // Seed all but one slot, then race two actual reservations.
    for (let i = 0; i < limit - 1; i++) await track(attempt(user.id, project.id, plan), run)
    const results = await Promise.allSettled([track(attempt(user.id, project.id, plan), run), track(attempt(user.id, project.id, plan), run)])
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1)
    const failure = results.find(r => r.status === "rejected")
    if (failure?.status === "rejected" && !(failure.reason instanceof quotaError)) {
      // Preserve the actual Prisma diagnostic rather than an opaque assertion.
      throw failure.reason
    }
    expect(failure?.status === "rejected" && failure.reason).toBeInstanceOf(quotaError)
    expect(run).toHaveBeenCalledTimes(limit)
    expect(await count(db, user.id)).toBe(limit)
    await expect(track(attempt(user.id, project.id, plan), run)).rejects.toBeInstanceOf(quotaError)
    expect(run).toHaveBeenCalledTimes(limit)
  })

  it("counts failed primary once and permits only one fallback", async () => {
    const { user, project } = await fixture("FREE")
    const id = randomUUID()
    await expect(track(attempt(user.id, project.id, "FREE", id), async () => { throw new Error("synthetic") })).rejects.toThrow("synthetic")
    const fallback = attempt(user.id, project.id, "FREE", id, true)
    await expect(track(fallback, async () => "ok")).resolves.toBe("ok")
    await expect(track(fallback, async () => "not allowed")).rejects.toBeInstanceOf(quotaError)
    expect(await count(db, user.id)).toBe(1)
  })

  it("rejects foreign project access before provider dispatch", async () => {
    const a = await fixture("FREE")
    const b = await fixture("FREE")
    const run = vi.fn(async () => "not allowed")
    await expect(track(attempt(a.user.id, b.project.id, "FREE"), run)).rejects.toBeInstanceOf(quotaError)
    expect(run).not.toHaveBeenCalled()
  })

  it.each([["login", 10], ["register", 3]] as const)("enforces %s account limit", async (kind, limit) => {
    const email = prefix + "-" + kind + "@example.invalid"
    rateKeys.push(createHmac("sha256", secret).update(kind + ":account:" + email).digest("hex"))
    // Freeze only Date to avoid fixed-window boundary during the test.
    vi.useFakeTimers({ toFake: ["Date"] })
    try {
      for (let i = 0; i < limit; i++) expect(await reserve(kind, new Headers(), email)).toBe(true)
      expect(await reserve(kind, new Headers(), email)).toBe(false)
    } finally { vi.useRealTimers() }
  })

  it("settles synthetic payment once, validates amount, preserves remaining days", async () => {
    const { user } = await fixture("FREE")
    const expiry = new Date(Date.now() + 10 * 86400000)
    await db.user.update({ where: { id: user.id }, data: { plan: "PRO", planExpiresAt: expiry } })
    const id = prefix + "-payment"
    await db.payment.create({ data: { userId: user.id, yookassaId: id, plan: "PRO", amount: 179900 } })
    const remote = { id, status: "succeeded" as const, metadata: { userId: user.id, plan: "PRO" }, amount: { value: "1799.00", currency: "RUB" } }
    expect((await settle({ ...remote, amount: { value: "1.00", currency: "RUB" } })).status).toBe("mismatch")
    const outcomes = await Promise.allSettled([settle(remote), settle(remote)])
    const rejected = outcomes.find(r => r.status === "rejected")
    if (rejected?.status === "rejected") throw rejected.reason
    const results = outcomes.flatMap(r => r.status === "fulfilled" ? [r.value] : [])
    expect(results.map(r => r.status).sort()).toEqual(["already_settled", "settled"])
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).planExpiresAt?.getTime()).toBe(expiry.getTime() + 30 * 86400000)
  })
})

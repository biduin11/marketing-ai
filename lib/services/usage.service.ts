import { prisma } from "@/lib/prisma"
import type { Prisma } from "@prisma/client"
import { PLAN_LIMITS, getEffectivePlan, type PlanName } from "@/lib/config/plans"

export interface UsageInfo {
  generationsUsed: number
  generationsLimit: number
  planName: PlanName
  isUnlimited: boolean
  planExpiresAt: Date | null
}

export async function getUsageThisMonth(
  userId: string, db: Prisma.TransactionClient = prisma, includeReservations = false,
): Promise<UsageInfo> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { plan: true, planExpiresAt: true },
  })
  const planName = getEffectivePlan(user?.plan ?? "FREE", user?.planExpiresAt ?? null)
  const limits = PLAN_LIMITS[planName]
  return {
    generationsUsed: await countMonthlyGenerations(db, userId, includeReservations),
    generationsLimit: limits.maxGenerationsPerMonth,
    planName,
    isUnlimited: limits.maxGenerationsPerMonth === Infinity,
    planExpiresAt: user?.planExpiresAt ?? null,
  }
}

/** One logical request consumes one slot, including failed and unresolved requests.
 * Preserve pre-cutover artifacts without double-counting new artifacts.
 * The migration creates a fixed cutover timestamp, not a per-process timestamp.
 */
export async function countMonthlyGenerations(
  db: Pick<Prisma.TransactionClient, "aiUsageAttempt" | "aiArtifact" | "businessResearchRun" | "$queryRaw">,
  userId: string,
  includeReservations = false,
): Promise<number> {
  const now = new Date()
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
  const settings = await db.$queryRaw<{ cutover: Date }[]>`SELECT "cutover" FROM "AiUsageCutover" WHERE id = 1`
  if (!settings[0]) throw new Error("AI usage migration is incomplete")
  const cutoff = settings[0].cutover
  const legacyEnd = cutoff < end ? cutoff : end
  const [legacy, tracked, research] = await Promise.all([
    legacyEnd > start ? db.aiArtifact.count({ where: { project: { userId }, type: { not: "BUSINESS_RESEARCH" }, createdAt: { gte: start, lt: legacyEnd } } }) : 0,
    db.aiUsageAttempt.count({ where: { userId, isFallback: false, createdAt: { gte: start, lt: end } } }),
    db.businessResearchRun.count({ where: { userId, OR: [
      { status: "SUCCEEDED", createdAt: { gte: start, lt: end } },
      ...(includeReservations ? [{ status: "RUNNING" as const, expiresAt: { gt: now } }] : []),
    ] } }),
  ])
  return legacy + tracked + research
}

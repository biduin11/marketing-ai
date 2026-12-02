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

export async function getUsageThisMonth(userId: string): Promise<UsageInfo> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { plan: true, planExpiresAt: true },
  })

  const planName = getEffectivePlan((user?.plan ?? "FREE") as PlanName, user?.planExpiresAt ?? null)
  const limits = PLAN_LIMITS[planName]

  const generationsUsed = await countMonthlyGenerations(prisma, userId)

  return {
    generationsUsed,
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
export async function countMonthlyGenerations(db: Pick<Prisma.TransactionClient, "aiUsageAttempt" | "aiArtifact" | "$queryRaw">, userId: string): Promise<number> {
  const now = new Date()
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
  const settings = await db.$queryRaw<{ cutover: Date }[]>`SELECT "cutover" FROM "AiUsageCutover" WHERE id = 1`
  if (!settings[0]) throw new Error("AI usage migration is incomplete")
  const cutoff = settings[0].cutover
  const legacyEnd = cutoff < end ? cutoff : end
  const [legacy, tracked] = await Promise.all([
    legacyEnd > start ? db.aiArtifact.count({ where: { project: { userId }, createdAt: { gte: start, lt: legacyEnd } } }) : Promise.resolve(0),
    db.aiUsageAttempt.count({ where: { userId, isFallback: false, createdAt: { gte: start, lt: end } } }),
  ])
  return legacy + tracked
}

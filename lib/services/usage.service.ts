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
  const now = new Date()
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  const [artifacts, research, reservations] = await Promise.all([
    db.aiArtifact.count({
      where: { project: { userId }, type: { not: "BUSINESS_RESEARCH" }, createdAt: { gte: startOfMonth } },
    }),
    db.businessResearchRun.count({
      where: { userId, status: "SUCCEEDED", createdAt: { gte: startOfMonth } },
    }),
    includeReservations ? db.businessResearchRun.count({
      where: { userId, status: "RUNNING", expiresAt: { gt: now } },
    }) : 0,
  ])
  return {
    generationsUsed: artifacts + research + reservations,
    generationsLimit: limits.maxGenerationsPerMonth,
    planName,
    isUnlimited: limits.maxGenerationsPerMonth === Infinity,
    planExpiresAt: user?.planExpiresAt ?? null,
  }
}

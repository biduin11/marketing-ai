"use server"

import { z } from "zod"
import { randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { computeSummary } from "@/lib/services/analytics.service"
import { companyAnalysisSchema } from "@/lib/ai/schemas/companyAnalysis"
import { strategySchema } from "@/lib/ai/schemas/strategy"

export type ClientAccessItem = {
  id: string
  token: string
  clientName: string | null
  clientEmail: string | null
  isActive: boolean
  expiresAt: string | null
  lastVisitAt: string | null
  createdAt: string
}

type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string }

function toItem(a: {
  id: string
  token: string
  clientName: string | null
  clientEmail: string | null
  isActive: boolean
  expiresAt: Date | null
  lastVisitAt: Date | null
  createdAt: Date
}): ClientAccessItem {
  return {
    id: a.id,
    token: a.token,
    clientName: a.clientName,
    clientEmail: a.clientEmail,
    isActive: a.isActive,
    expiresAt: a.expiresAt ? a.expiresAt.toISOString() : null,
    lastVisitAt: a.lastVisitAt ? a.lastVisitAt.toISOString() : null,
    createdAt: a.createdAt.toISOString(),
  }
}

async function ownedProject(projectId: string) {
  const session = await auth()
  if (!session?.user?.id) return null
  return prisma.project.findFirst({
    where: { id: projectId, userId: session.user.id },
    select: { id: true },
  })
}

export async function getClientAccesses(projectId: string): Promise<ClientAccessItem[]> {
  const project = await ownedProject(projectId)
  if (!project) return []

  const accesses = await prisma.clientAccess.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
  })
  return accesses.map(toItem)
}

const createSchema = z.object({
  projectId: z.string().min(1),
  clientName: z.string().max(120).optional(),
  clientEmail: z.string().email().max(200).optional().or(z.literal("")),
  expiresInDays: z.union([z.literal(7), z.literal(30), z.literal(90)]).nullable().optional(),
})

export async function createClientAccess(
  input: z.infer<typeof createSchema>
): Promise<ActionResult<ClientAccessItem>> {
  const parsed = createSchema.safeParse(input)
  if (!parsed.success) return { success: false, error: "Ошибка валидации" }

  const project = await ownedProject(parsed.data.projectId)
  if (!project) return { success: false, error: "Проект не найден" }

  const { clientName, clientEmail, expiresInDays } = parsed.data
  const expiresAt = expiresInDays
    ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000)
    : null

  const access = await prisma.clientAccess.create({
    data: {
      projectId: project.id,
      token: randomBytes(32).toString("base64url"),
      clientName: clientName?.trim() || null,
      clientEmail: clientEmail?.trim() || null,
      expiresAt,
    },
  })

  revalidatePath("/settings")
  return { success: true, data: toItem(access) }
}

export async function revokeClientAccess(id: string): Promise<ActionResult<null>> {
  const session = await auth()
  if (!session?.user?.id) return { success: false, error: "Не авторизован" }

  const access = await prisma.clientAccess.findFirst({
    where: { id, project: { userId: session.user.id } },
    select: { id: true },
  })
  if (!access) return { success: false, error: "Доступ не найден" }

  await prisma.clientAccess.update({
    where: { id },
    data: { isActive: false },
  })

  revalidatePath("/settings")
  return { success: true, data: null }
}

export type ClientDashboardData = {
  project: {
    name: string
    niche: string | null
  }
  updatedAt: string
  companyAnalysis: {
    score: number
    level: string
    summary: string
  } | null
  strategy: {
    horizon: number
    kpi: { name: string; target: string }[]
  } | null
  metrics: {
    romi: number | null
    cac: number | null
    leads: number | null
    revenue: number | null
  } | null
  recommendations: { title: string; body: string }[]
}

/** Public lookup — no auth. Validates token liveness and records the visit. */
export async function getProjectByToken(token: string): Promise<ClientDashboardData | null> {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{20,128}$/.test(token)) return null
  const now = new Date()
  const access = await prisma.clientAccess.findUnique({
    where: { token },
    include: { project: true },
  })
  if (!access || !access.isActive) return null
  if (access.expiresAt && access.expiresAt <= now) return null

  const { project } = access

  const [companyArtifact, strategyArtifact, monthMetrics] = await Promise.all([
    prisma.aiArtifact.findFirst({
      where: { projectId: project.id, type: "COMPANY_ANALYSIS" },
      orderBy: { createdAt: "desc" },
    }),
    prisma.aiArtifact.findFirst({
      where: {
        projectId: project.id,
        type: { in: ["STRATEGY_30", "STRATEGY_90", "STRATEGY_180", "STRATEGY_365"] },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.metric.findMany({
      where: {
        projectId: project.id,
        source: "MANUAL", knownFields: { hasEvery: ["spend", "revenue", "leads", "clicks", "impressions"] },
        date: { gte: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)), lte: now },
      },
    }),
  ])

  let companyAnalysis: ClientDashboardData["companyAnalysis"] = null
  let recommendations: ClientDashboardData["recommendations"] = []
  if (companyArtifact) {
    const parsed = companyAnalysisSchema.safeParse(companyArtifact.payload)
    if (parsed.success) {
      companyAnalysis = {
        score: parsed.data.score,
        level: parsed.data.level,
        summary: parsed.data.summary,
      }
      recommendations = parsed.data.recommendations
        .slice(0, 3)
        .map((r) => ({ title: r.title, body: r.body }))
    }
  }

  let strategy: ClientDashboardData["strategy"] = null
  if (strategyArtifact) {
    const parsed = strategySchema.safeParse(strategyArtifact.payload)
    if (parsed.success) {
      strategy = { horizon: parsed.data.horizon, kpi: parsed.data.kpi }
    }
  }

  let metrics: ClientDashboardData["metrics"] = null
  if (monthMetrics.length > 0) {
    const summary = computeSummary(monthMetrics)
    metrics = {
      romi: summary.finance.romi == null ? null : Math.round(summary.finance.romi),
      cac: summary.finance.cac == null ? null : Math.round(summary.finance.cac),
      leads: summary.totalLeads,
      revenue: Math.round(summary.totalRevenue),
    }
  }

  const visit = await prisma.clientAccess.updateMany({
    where: { id: access.id, isActive: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    data: { lastVisitAt: new Date() },
  })
  if (visit.count !== 1) return null

  const updatedAt = [companyArtifact?.createdAt, strategyArtifact?.createdAt, project.updatedAt, ...monthMetrics.map(m => m.updatedAt)]
    .filter((d): d is Date => d != null)
    .sort((a, b) => b.getTime() - a.getTime())[0]

  return {
    project: { name: project.name, niche: project.niche },
    updatedAt: updatedAt.toISOString(),
    companyAnalysis,
    strategy,
    metrics,
    recommendations,
  }
}

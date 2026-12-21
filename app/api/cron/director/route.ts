import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { generateDirectorAnalysis } from "@/lib/services/director.service"
import { getEffectivePlan } from "@/lib/config/plans"
import type { Metric } from "@prisma/client"
import { directorAnalysisSchema } from "@/lib/ai/schemas/directorAnalysis"
import { createInternalSignal as createSignal } from "@/lib/services/inbox.service"
import {
  computeSummary,
  computeChannelBreakdown,
  filterByRange,
} from "@/lib/services/analytics.service"

export const runtime = "nodejs"
export const maxDuration = 300

const MAX_PROJECTS_IN_FLIGHT = 4
const PROVIDER_TIMEOUT_MS = 45_000
// Leave room for both provider calls, quota transactions, and writes.
const LAST_PROJECT_START_MS = 100_000

export async function GET(request: Request): Promise<NextResponse> {
  const startDeadline = Date.now() + LAST_PROJECT_START_MS
  const authHeader = request.headers.get("Authorization")
  const cronSecret = process.env.CRON_SECRET

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const activeProjects = await prisma.project.findMany({
    where: { status: "ACTIVE" },
    include: { user: { select: { plan: true, planExpiresAt: true } } },
    orderBy: { id: "asc" },
  })
  const attempts = await prisma.aiUsageAttempt.groupBy({
    by: ["projectId"],
    where: { task: "DIRECTOR", projectId: { in: activeProjects.map(({ id }) => id) }, isFallback: false },
    _max: { createdAt: true },
  })
  const lastAttempt = new Map(attempts.map(({ projectId, _max }) => [projectId, _max.createdAt?.getTime() ?? 0]))
  activeProjects.sort((a, b) => (lastAttempt.get(a.id) ?? 0) - (lastAttempt.get(b.id) ?? 0))

  let processed = 0
  let nextProject = 0
  const errors: string[] = []

  async function processProjects() {
    while (nextProject < activeProjects.length && Date.now() < startDeadline) {
      const project = activeProjects[nextProject++]!
      try {
        const plan = getEffectivePlan(project.user.plan, project.user.planExpiresAt)
        const metrics = await prisma.metric.findMany({ where: { projectId: project.id, source: "MANUAL", knownFields: { hasEvery: ["spend", "revenue", "leads", "clicks", "impressions"] } }, orderBy: { date: "asc" } })
        const artifact = await generateDirectorAnalysis(project, plan, metrics, { timeoutMs: PROVIDER_TIMEOUT_MS })
        await createInboxSignalsFromDirector(project.id, artifact.payload, metrics)
        processed++
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error"
        errors.push(`${project.id}: ${message}`)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_PROJECTS_IN_FLIGHT, activeProjects.length) }, processProjects))

  return NextResponse.json({ processed, errors, deferred: activeProjects.length - nextProject, total: activeProjects.length })
}

async function createInboxSignalsFromDirector(
  projectId: string,
  payload: unknown,
  metrics: Metric[]
): Promise<void> {
  const parsed = directorAnalysisSchema.safeParse(payload)
  if (!parsed.success) return

  const { problems, opportunities, risks, priorities } = parsed.data

  // Top problem → HIGH signal
  const topProblem = problems[0]
  if (topProblem) {
    await createSignal({
      projectId,
      type: "STRATEGY",
      priority: "HIGH",
      title: topProblem.title,
      body: topProblem.impact,
      action: "Открыть командный центр",
      actionHref: "/director",
    })
  }

  // High severity risks → HIGH signals
  for (const risk of risks.filter((r) => r.severity === "high").slice(0, 2)) {
    await createSignal({
      projectId,
      type: "STRATEGY",
      priority: "HIGH",
      title: `⚠️ Риск: ${risk.title}`,
      body: "AI Директор обнаружил высокоуровневый риск. Требует немедленного внимания.",
      action: "Посмотреть стратегию",
      actionHref: "/director",
    })
  }

  // Top opportunity → MEDIUM signal
  const topOpportunity = opportunities[0]
  if (topOpportunity) {
    await createSignal({
      projectId,
      type: "STRATEGY",
      priority: "MEDIUM",
      title: `Возможность: ${topOpportunity.title}`,
      body: topOpportunity.potential,
      action: "Открыть командный центр",
      actionHref: "/director",
    })
  }

  // Priority action #1 → MEDIUM signal
  const topPriority = priorities.find((p) => p.order === 1) ?? priorities[0]
  if (topPriority) {
    await createSignal({
      projectId,
      type: "STRATEGY",
      priority: "MEDIUM",
      title: `Приоритет дня: ${topPriority.action}`,
      body: topPriority.reason,
      action: "Открыть стратегию",
      actionHref: "/strategy",
    })
  }

  // Anomaly detection from metrics
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const prevMonthLastDay = new Date(now.getFullYear(), now.getMonth(), 0).getDate()
  const prevMonthEnd = new Date(now.getFullYear(), now.getMonth() - 1, Math.min(now.getDate(), prevMonthLastDay), 23, 59, 59, 999)

  const currentMetrics = filterByRange(metrics, monthStart, now)
  const prevMetrics = filterByRange(metrics, prevMonthStart, prevMonthEnd)

  if (currentMetrics.length > 0 && prevMetrics.length > 0) {
    const current = computeSummary(currentMetrics)
    const prev = computeSummary(prevMetrics)

    if (prev.totalRevenue > 0) {
      const revenueDelta = ((current.totalRevenue - prev.totalRevenue) / prev.totalRevenue) * 100
      if (revenueDelta < -20) {
        await createSignal({
          projectId,
          type: "ANOMALY",
          priority: "HIGH",
          title: `Выручка упала на ${Math.abs(revenueDelta).toFixed(0)}% vs прошлый месяц`,
          body: `Текущий месяц: ${current.totalRevenue.toLocaleString("ru-RU")} ₽. Прошлый месяц: ${prev.totalRevenue.toLocaleString("ru-RU")} ₽. Проверьте каналы привлечения.`,
          action: "Открыть аналитику",
          actionHref: "/analytics",
        })
      } else if (revenueDelta > 30) {
        await createSignal({
          projectId,
          type: "ANOMALY",
          priority: "MEDIUM",
          title: `Выручка выросла на ${revenueDelta.toFixed(0)}% vs прошлый месяц`,
          body: `Отличный результат! Текущий месяц: ${current.totalRevenue.toLocaleString("ru-RU")} ₽. Проанализируйте что сработало.`,
          action: "Открыть аналитику",
          actionHref: "/analytics",
        })
      }
    }

    if (prev.totalLeads > 0) {
      const leadsDelta = ((current.totalLeads - prev.totalLeads) / prev.totalLeads) * 100
      if (leadsDelta < -20) {
        await createSignal({
          projectId,
          type: "ANOMALY",
          priority: "HIGH",
          title: `Лиды упали на ${Math.abs(leadsDelta).toFixed(0)}% vs прошлый месяц`,
          body: `Текущий месяц: ${current.totalLeads} лидов. Прошлый месяц: ${prev.totalLeads} лидов. Проверьте рекламные кампании.`,
          action: "Открыть аналитику",
          actionHref: "/analytics",
        })
      }
    }

    // Top channel signal
    const channels = computeChannelBreakdown(currentMetrics).filter(c => c.finance.romi != null).sort((a, b) => (b.finance.romi ?? 0) - (a.finance.romi ?? 0))
    if (channels.length > 1) {
      const best = channels[0]
      const worst = channels[channels.length - 1]
      if (best.finance.romi != null && worst.finance.romi != null && best.finance.romi > 0 && worst.finance.romi < 0) {
        await createSignal({
          projectId,
          type: "ANOMALY",
          priority: "MEDIUM",
          title: `${worst.channel} даёт отрицательный ROMI`,
          body: `ROMI канала ${worst.channel}: ${worst.finance.romi.toFixed(1)}%. Проверьте полноту затрат и атрибуцию перед изменением бюджета.`,
          action: "Открыть аналитику",
          actionHref: "/analytics",
        })
      }
    }
  }
}

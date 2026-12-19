"use server"

import { auth } from "@/auth"
import { randomUUID } from "node:crypto"
import { requireProvider } from "@/lib/ai/provider-config"
import { trackAiAttempt } from "@/lib/ai/usage-context"
import { canGenerateAi } from "@/lib/gates"
import { GEMINI_MODEL } from "@/lib/ai/gemini-client"
import { prisma } from "@/lib/prisma"
import { generateTextWithGemini } from "@/lib/ai/generate-with-gemini"
import { generateTextWithOpenAI } from "@/lib/ai/generate-with-openai"
import { OPENAI_FAST_MODEL } from "@/lib/ai/models"
import { getLatestArtifact } from "@/lib/services/artifacts"
import { listMetrics } from "@/lib/actions/metrics"
import { computeSummary, computeChannelBreakdown, filterByRange } from "@/lib/services/analytics.service"
import { z } from "zod"

const chatInputSchema = z.object({
  projectId: z.string().min(1),
  message: z.string().min(1).max(2000),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().max(8000),
  })).max(20),
})

export type ChatMessage = { role: "user" | "assistant"; content: string }

type ChatResult =
  | { success: true; reply: string }
  | { success: false; error: string }

async function buildProjectContext(projectId: string): Promise<string> {
  const [
    project,
    companyArtifact,
    audienceArtifact,
    competitorArtifact,
    offerArtifact,
    strategyArtifact,
    contentArtifact,
    directorArtifact,
    metrics,
  ] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId } }),
    getLatestArtifact(projectId, "COMPANY_ANALYSIS"),
    getLatestArtifact(projectId, "AUDIENCE_SEGMENTS"),
    getLatestArtifact(projectId, "COMPETITOR_ANALYSIS"),
    getLatestArtifact(projectId, "OFFER"),
    getLatestArtifact(projectId, "STRATEGY_30"),
    getLatestArtifact(projectId, "CONTENT_PLAN"),
    getLatestArtifact(projectId, "DIRECTOR_DAILY"),
    listMetrics(projectId),
  ])

  if (!project) return ""

  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const monthlyMetrics = filterByRange(metrics, monthStart, now)
  const summary = monthlyMetrics.length > 0 ? computeSummary(monthlyMetrics) : null
  const channels = monthlyMetrics.length > 0
    ? computeChannelBreakdown(monthlyMetrics).filter(c => c.finance.romi != null).sort((a, b) => (b.finance.romi ?? 0) - (a.finance.romi ?? 0))
    : []

  const lines: string[] = [
    `=== ПРОЕКТ: ${project.name} ===`,
    `Ниша: ${project.niche ?? "не указана"}`,
    `Сайт: ${project.website ?? "не указан"}`,
    `Бюджет: ${project.budget ? `${project.budget.toLocaleString("ru-RU")} ₽/мес` : "не указан"}`,
    `Цели: ${project.goals ?? "не указаны"}`,
    "",
  ]

  if (companyArtifact) {
    lines.push("--- АНАЛИЗ КОМПАНИИ ---")
    lines.push(JSON.stringify(companyArtifact.payload, null, 0).slice(0, 2000))
    lines.push("")
  }

  if (audienceArtifact) {
    lines.push("--- АУДИТОРИЯ ---")
    lines.push(JSON.stringify(audienceArtifact.payload, null, 0).slice(0, 1500))
    lines.push("")
  }

  if (competitorArtifact) {
    lines.push("--- КОНКУРЕНТЫ ---")
    lines.push(JSON.stringify(competitorArtifact.payload, null, 0).slice(0, 1500))
    lines.push("")
  }

  if (offerArtifact) {
    lines.push("--- ОФФЕР ---")
    lines.push(JSON.stringify(offerArtifact.payload, null, 0).slice(0, 1000))
    lines.push("")
  }

  if (strategyArtifact) {
    lines.push("--- СТРАТЕГИЯ (30 дней) ---")
    lines.push(JSON.stringify(strategyArtifact.payload, null, 0).slice(0, 1500))
    lines.push("")
  }

  if (contentArtifact) {
    lines.push("--- КОНТЕНТ-ПЛАН ---")
    const payload = contentArtifact.payload as { summary?: string }
    lines.push(payload.summary ?? JSON.stringify(contentArtifact.payload, null, 0).slice(0, 800))
    lines.push("")
  }

  if (directorArtifact) {
    lines.push("--- AI ДИРЕКТОР (последний анализ) ---")
    lines.push(JSON.stringify(directorArtifact.payload, null, 0).slice(0, 1500))
    lines.push("")
  }

  if (summary) {
    lines.push("--- МЕТРИКИ (текущий месяц) ---")
    lines.push(`Расходы: ${summary.totalSpend.toLocaleString("ru-RU")} ₽`)
    lines.push(`Выручка: ${summary.totalRevenue.toLocaleString("ru-RU")} ₽`)
    lines.push(`ROMI: ${summary.finance.romi == null ? "нет данных" : summary.finance.romi.toFixed(1) + "%"}`)
    lines.push(`Лиды: ${summary.totalLeads}`)
    lines.push(`CAC: ${summary.finance.cac == null ? "нет данных" : summary.finance.cac.toLocaleString("ru-RU") + " ₽"}`)
    if (channels.length > 0) {
      lines.push(`Канал с максимальным известным ROMI: ${channels[0].channel} (${channels[0].finance.romi?.toFixed(1)}%)`)
    }
    lines.push("")
  }

  return lines.join("\n")
}

export async function sendProjectChatMessage(raw: unknown): Promise<ChatResult> {
  const session = await auth()
  if (!session?.user?.id) return { success: false, error: "Не авторизован" }

  const parsed = chatInputSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: "Неверный запрос" }

  const { projectId, message, history } = parsed.data

  const project = await prisma.project.findFirst({
    where: { id: projectId, userId: session.user.id },
  })
  if (!project) return { success: false, error: "Нет доступа" }

  const gate = await canGenerateAi(session.user.id)
  if (!gate.allowed) return { success: false, error: gate.reason ?? "Лимит генераций исчерпан" }
  const attempt = { requestId: randomUUID(), userId: session.user.id, projectId, task: "CHAT", plan: gate.plan, isFallback: false }
  const context = await buildProjectContext(projectId)

  const systemPrompt = `Ты — AI-ассистент маркетолога в приложении AI Marketing OS.

У тебя есть полный контекст проекта пользователя:

${context}

Отвечай только на русском языке. Давай конкретные, actionable ответы на основе данных проекта.
Если данных недостаточно — честно скажи об этом. Будь краток: 2-4 абзаца максимум, если не просят подробнее.`

  try {
    if (process.env.AI_PROVIDER === "gemini") {
      requireProvider("gemini")
      const transcript = history.map((m) => `${m.role === "user" ? "Пользователь" : "Ассистент"}: ${m.content}`).join("\n")
      const reply = await trackAiAttempt({ ...attempt, provider: "gemini", model: GEMINI_MODEL }, () => generateTextWithGemini({
        system: systemPrompt,
        user: transcript ? `${transcript}\nПользователь: ${message}` : message,
        maxTokens: 2048,
      }))
      return { success: true, reply }
    }

    requireProvider("openai")
    const reply = await trackAiAttempt({ ...attempt, provider: "openai", model: OPENAI_FAST_MODEL }, () => generateTextWithOpenAI({
      system: systemPrompt,
      messages: [
        ...history.map((m) => ({ role: m.role, content: m.content })),
        { role: "user" as const, content: message },
      ],
      maxTokens: 2048,
    }))

    return { success: true, reply }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ошибка AI"
    return { success: false, error: message }
  }
}

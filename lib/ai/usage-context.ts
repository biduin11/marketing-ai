import { AsyncLocalStorage } from "node:async_hooks"
import { prisma } from "@/lib/prisma"
import { PLAN_LIMITS, getEffectivePlan } from "@/lib/config/plans"
import { countMonthlyGenerations } from "@/lib/services/usage.service"

interface Attempt {
  requestId: string
  userId: string
  projectId: string
  task: string
  plan: string
  provider: string
  model: string
  isFallback: boolean
}
interface Usage {
  model?: string
  inputTokens?: number
  outputTokens?: number
  complexBilling?: boolean
}
const usage = new AsyncLocalStorage<Usage>()

function tokenCount(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 2147483647 ? value : undefined
}

export function captureProviderUsage(model: string, input?: number, output?: number, cached?: number, complexBilling = false) {
  const state = usage.getStore()
  if (!state) return
  state.model = model
  state.inputTokens = tokenCount(input)
  state.outputTokens = tokenCount(output)
  state.complexBilling = complexBilling || !!cached
}

/** Rates are explicit deployment configuration, never guessed from model names.
 * Cached/complex billing is not estimated using flat rates.
 */
export function estimateCostUsd(provider: string, model: string, input?: number, output?: number): number | null {
  if (input == null || output == null) return null
  try {
    const rates = JSON.parse(process.env.AI_USAGE_RATES_JSON ?? "{}") as Record<string, { input: number; output: number }>
    const rate = rates[provider + ":" + model]
    if (!rate || !Number.isFinite(rate.input) || !Number.isFinite(rate.output) || rate.input < 0 || rate.output < 0) return null
    const cost = (input * rate.input + output * rate.output) / 1_000_000
    return Number.isFinite(cost) ? cost : null
  } catch { return null }
}

export class AiQuotaError extends Error {}

export async function trackAiAttempt<T>(attempt: Attempt, run: () => Promise<T>): Promise<T> {
  const started = Date.now()
  // Fail before dispatch if the attempt cannot be recorded.
  const row = await prisma.$transaction(async tx => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE id = ${attempt.userId} FOR UPDATE`
    if (!locked.length) throw new AiQuotaError("Пользователь не найден")
    const user = await tx.user.findUniqueOrThrow({ where: { id: attempt.userId } })
    const plan = getEffectivePlan(user.plan, user.planExpiresAt)
    if (plan !== attempt.plan) throw new AiQuotaError("Тариф изменился. Повторите запрос.")
    const project = await tx.project.findFirst({ where: { id: attempt.projectId, userId: attempt.userId }, select: { id: true } })
    if (!project) throw new AiQuotaError("Нет доступа к проекту")
    if (!attempt.isFallback) {
      const limit = PLAN_LIMITS[plan].maxGenerationsPerMonth
      if (Number.isFinite(limit) && await countMonthlyGenerations(tx, user.id, true) >= limit) {
        throw new AiQuotaError("Лимит генераций исчерпан")
      }
    } else {
      const primary = await tx.aiUsageAttempt.findFirst({ where: { requestId: attempt.requestId, userId: user.id, projectId: project.id, isFallback: false, status: "ERROR" } })
      const existing = await tx.aiUsageAttempt.findFirst({ where: { requestId: attempt.requestId, isFallback: true } })
      if (!primary || existing) throw new AiQuotaError("Повторная попытка недоступна")
    }
    return tx.aiUsageAttempt.create({ data: attempt })
  }, { isolationLevel: "ReadCommitted", maxWait: 15000, timeout: 30000 })
  const state: Usage = {}
  let status = "ERROR"
  try {
    const result = await usage.run(state, run)
    status = "SUCCESS"
    return result
  } finally {
    const model = state.model ?? attempt.model
    try {
      await prisma.aiUsageAttempt.update({ where: { id: row.id }, data: {
        status, model, inputTokens: state.inputTokens, outputTokens: state.outputTokens,
        durationMs: Date.now() - started,
        estimatedCostUsd: state.complexBilling ? null : estimateCostUsd(attempt.provider, model, state.inputTokens, state.outputTokens),
      } })
    } catch {
      // Preserve the original outcome; STARTED means an unresolved attempt, not zero usage.
      console.error("AI usage finalization failed")
    }
  }
}

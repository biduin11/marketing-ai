import Anthropic from "@anthropic-ai/sdk"
import OpenAI from "openai"

const globalForAnthropic = globalThis as unknown as {
  anthropic: Anthropic | undefined
}

/**
 * ANTHROPIC_BASE_URL lets this point at an Anthropic-API-compatible router
 * instead of api.anthropic.com — e.g. router.cheap, which proxies Anthropic's
 * native request/tool-use format under its own base URL, with an
 * ANTHROPIC_API_KEY issued by router.cheap rather than Anthropic directly.
 * It does NOT proxy Anthropic's native web_search_20250305 server-side tool
 * (confirmed with router.cheap support) — web search for
 * COMPETITORS/REPUTATION/MARKET runs separately via Tavily
 * (lib/services/tavily.service.ts) and is embedded as prompt text instead.
 */
// Optional provider credentials are checked only when that provider is used.
let anthropicClient: Anthropic | undefined

export function normalizeAnthropicBaseURL(value: string | undefined): string | undefined {
  return value?.trim().replace(/\/+$/, "").replace(/\/v1$/, "") || undefined
}

export function getAnthropicClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set")
  anthropicClient ??= globalForAnthropic.anthropic ?? new Anthropic({
    apiKey,
    baseURL: normalizeAnthropicBaseURL(process.env.ANTHROPIC_BASE_URL),
  })
  if (process.env.NODE_ENV !== "production") globalForAnthropic.anthropic = anthropicClient
  return anthropicClient
}

/** Model used for all DeepSeek-backed generations (deepseek-chat/V3 — not reasoner, see generate-with-deepseek.ts). */
export const DEEPSEEK_MODEL = "deepseek-chat"

/**
 * DeepSeek — OpenAI-compatible API. Lazily instantiated (like the Gemini
 * client in gemini-client.ts) so importing this module doesn't throw when
 * DEEPSEEK_API_KEY is unset and no task routes to DeepSeek yet.
 */
let deepseekClient: OpenAI | null = null

// DeepSeek — заготовка для будущего подключения
// Для активации: назначить задачи в lib/ai/models.ts
// Документация: https://api-docs.deepseek.com
// Модели: deepseek-chat (V3), deepseek-reasoner (R1)
// JSON mode поддерживается только в deepseek-chat
export function getDeepSeekClient(): OpenAI {
  if (!deepseekClient) {
    const apiKey = process.env.DEEPSEEK_API_KEY
    if (!apiKey) {
      throw new Error("DEEPSEEK_API_KEY is not set")
    }
    deepseekClient = new OpenAI({ apiKey, baseURL: "https://api.deepseek.com" })
  }
  return deepseekClient
}

// Gemini client lives in lib/ai/gemini-client.ts (getGeminiClient() + GEMINI_MODEL) —
// not duplicated here to avoid two separate lazy-init implementations drifting apart.

/**
 * Fallback model for generateStructuredWithOpenAI() when a caller doesn't
 * specify one — in practice every task in lib/ai/models.ts passes its own
 * `model` explicitly via routeAI, so this default is rarely hit.
 */
export const OPENAI_MODEL = "gpt-6.1-sol"

/**
 * OpenAI-compatible client. Lazily instantiated (same reasoning as
 * getDeepSeekClient) so importing this module doesn't throw when
 * OPENAI_API_KEY is unset and no task routes to OpenAI yet.
 *
 * OPENAI_BASE_URL lets this point at an OpenAI-compatible router instead of
 * api.openai.com — currently router.cheap, with a router.cheap API key in
 * OPENAI_API_KEY. Model ids must match whatever that router exposes (see
 * lib/ai/models.ts).
 */
let openaiClient: OpenAI | null = null

export function getOpenAIClient(): OpenAI {
  if (!openaiClient) {
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is not set")
    }
    openaiClient = new OpenAI({
      apiKey,
      baseURL: process.env.OPENAI_BASE_URL || undefined,
    })
  }
  return openaiClient
}

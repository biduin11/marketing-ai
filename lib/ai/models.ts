/**
 * Task → provider/model routing, consumed by lib/ai/router.ts.
 *
 * Model selection is per (task, plan): each task defines a `byPlan` matrix
 * with an entry for FREE/PRO/MAX. Both "anthropic" and "openai" providers
 * point at router.cheap — a single router.cheap key (in both
 * ANTHROPIC_API_KEY and OPENAI_API_KEY, with ANTHROPIC_BASE_URL/
 * OPENAI_BASE_URL pointed at router.cheap's respective compatible endpoints
 * — see lib/ai/client.ts) covers every task here. "anthropic" tasks get
 * native tool-forced structured output via generate-with-anthropic.ts.
 * "openai" tasks pass the JSON Schema to a required function call via
 * Responses for GPT-6.1 Sol and Chat Completions for the other models.
 *
 * COMPETITORS/REPUTATION/MARKET have `requiresSearch: true` — a marker
 * consumed by the service layer (reputation/competitor/market.service.ts),
 * which runs the actual web search via Tavily (lib/services/tavily.service.ts)
 * and embeds the results as text in the prompt before calling routeAI. It is
 * NOT passed to the Anthropic API — router.cheap doesn't proxy Anthropic's
 * native web_search_20250305 server-side tool, so search now happens entirely
 * outside the model call. Because the search results arrive as plain prompt
 * text, any provider can analyze them — ClaudeHub is a valid automatic
 * fallback for these tasks too (see router.ts).
 *
 * COMPETITORS/REPUTATION/MARKET have `byPlan.FREE: null` — gated on
 * PLAN_LIMITS[plan].webSearch in lib/gates.ts before the service layer ever
 * calls resolveTaskConfig, so the throw below is a defensive backstop, not
 * the primary gate.
 */
import type { PlanName } from "@/lib/config/plans"

export type { PlanName }

export type AIProvider = "anthropic" | "openai" | "gemini" | "claudehub"

export const OPENAI_FAST_MODEL = "gpt-6-luna"

interface TaskModelConfig {
  /** Only anthropic/openai — gemini/claudehub are fallback-only, never a task's primary provider (see routeAI in lib/ai/router.ts). */
  provider: Extract<AIProvider, "anthropic" | "openai">
  model: string
}

interface TaskDefinition {
  requiresSearch: boolean
  byPlan: Record<PlanName, TaskModelConfig | null>
}

export const AI_TASKS = {
  BUSINESS_RESEARCH: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "anthropic", model: "claude-haiku-4-5" },
      PRO: { provider: "anthropic", model: "claude-sonnet-4-6" },
      MAX: { provider: "anthropic", model: "claude-sonnet-4-6" },
    },
  },
  // ═══ ANTHROPIC (via router.cheap) — стратегический анализ ═══
  COMPANY_ANALYSIS: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "anthropic", model: "claude-sonnet-5" },
      PRO: { provider: "anthropic", model: "claude-sonnet-5" },
      MAX: { provider: "anthropic", model: "claude-opus-4-8" },
    },
  },
  SWOT: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "anthropic", model: "claude-sonnet-5" },
      PRO: { provider: "anthropic", model: "claude-sonnet-5" },
      MAX: { provider: "anthropic", model: "claude-opus-4-8" },
    },
  },
  STRATEGY: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "anthropic", model: "claude-sonnet-5" },
      PRO: { provider: "anthropic", model: "claude-sonnet-5" },
      MAX: { provider: "anthropic", model: "claude-opus-4-8" },
    },
  },
  POSITIONING: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "anthropic", model: "claude-sonnet-5" },
      PRO: { provider: "anthropic", model: "claude-sonnet-5" },
      MAX: { provider: "anthropic", model: "claude-opus-4-8" },
    },
  },

  // ═══ ANTHROPIC (via router.cheap) — требует предварительного поиска (Tavily), недоступно на FREE ═══
  COMPETITORS: {
    requiresSearch: true,
    byPlan: {
      FREE: null,
      PRO: { provider: "anthropic", model: "claude-sonnet-5" },
      MAX: { provider: "anthropic", model: "claude-opus-4-8" },
    },
  },
  REPUTATION: {
    requiresSearch: true,
    byPlan: {
      FREE: null,
      PRO: { provider: "anthropic", model: "claude-sonnet-5" },
      MAX: { provider: "anthropic", model: "claude-opus-4-8" },
    },
  },
  MARKET: {
    requiresSearch: true,
    byPlan: {
      FREE: null,
      PRO: { provider: "anthropic", model: "claude-sonnet-5" },
      MAX: { provider: "anthropic", model: "claude-opus-4-8" },
    },
  },

  // ═══ OPENAI — структурированный анализ ═══
  CJM: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "openai", model: OPENAI_FAST_MODEL },
      PRO: { provider: "openai", model: "gpt-6.1-sol" },
      MAX: { provider: "openai", model: "gpt-6.1-sol" },
    },
  },
  AUDIENCE: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "openai", model: OPENAI_FAST_MODEL },
      PRO: { provider: "openai", model: "gpt-6.1-sol" },
      MAX: { provider: "openai", model: "gpt-6.1-sol" },
    },
  },
  PRODUCT: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "openai", model: OPENAI_FAST_MODEL },
      PRO: { provider: "openai", model: "gpt-6.1-sol" },
      MAX: { provider: "openai", model: "gpt-6.1-sol" },
    },
  },
  BRIEFS: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "openai", model: OPENAI_FAST_MODEL },
      PRO: { provider: "openai", model: "gpt-6.1-sol" },
      MAX: { provider: "openai", model: "gpt-6.1-sol" },
    },
  },
  EXPRESS_AUDIT: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "openai", model: OPENAI_FAST_MODEL },
      PRO: { provider: "openai", model: "gpt-6.1-sol" },
      MAX: { provider: "openai", model: "gpt-6.1-sol" },
    },
  },

  // ═══ OPENAI — копирайтинг и частые/лёгкие генерации ═══
  PLATFORM_UTP: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "openai", model: OPENAI_FAST_MODEL },
      PRO: { provider: "openai", model: OPENAI_FAST_MODEL },
      MAX: { provider: "openai", model: "gpt-6.1-sol" },
    },
  },
  SPRINT: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "openai", model: OPENAI_FAST_MODEL },
      PRO: { provider: "openai", model: OPENAI_FAST_MODEL },
      MAX: { provider: "openai", model: "gpt-6.1-sol" },
    },
  },
  OFFERS: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "openai", model: OPENAI_FAST_MODEL },
      PRO: { provider: "openai", model: OPENAI_FAST_MODEL },
      MAX: { provider: "openai", model: "gpt-6.1-sol" },
    },
  },
  CONTENT_PLAN: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "openai", model: OPENAI_FAST_MODEL },
      PRO: { provider: "openai", model: OPENAI_FAST_MODEL },
      MAX: { provider: "openai", model: "gpt-6.1-sol" },
    },
  },
  DIRECTOR: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "openai", model: OPENAI_FAST_MODEL },
      PRO: { provider: "openai", model: OPENAI_FAST_MODEL },
      MAX: { provider: "openai", model: "gpt-6.1-sol" },
    },
  },
  REPORT: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "openai", model: OPENAI_FAST_MODEL },
      PRO: { provider: "openai", model: OPENAI_FAST_MODEL },
      MAX: { provider: "openai", model: "gpt-6.1-sol" },
    },
  },
  PERIOD_COMPARISON: {
    requiresSearch: false,
    byPlan: {
      FREE: { provider: "openai", model: OPENAI_FAST_MODEL },
      PRO: { provider: "openai", model: OPENAI_FAST_MODEL },
      MAX: { provider: "openai", model: "gpt-6.1-sol" },
    },
  },
} as const satisfies Record<string, TaskDefinition>

export type AITask = keyof typeof AI_TASKS

/** Resolves the provider/model for a task at a given plan tier. Throws if the
 * task has no config for that plan (search tasks on FREE) — callers must
 * gate on PLAN_LIMITS[plan].webSearch (lib/gates.ts) before reaching this. */
export function resolveTaskConfig(
  task: AITask,
  plan: PlanName
): TaskModelConfig & { requiresSearch: boolean } {
  const definition = AI_TASKS[task]
  const config = definition.byPlan[plan]
  if (!config) {
    throw new Error(`Task ${task} is not available on plan ${plan}`)
  }
  return { ...config, requiresSearch: definition.requiresSearch }
}

import { afterEach, expect, it, vi } from "vitest"

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

it("imports provider clients without AI credentials or database configuration", async () => {
  for (const key of ["ANTHROPIC_API_KEY", "OPENAI_API_KEY", "DEEPSEEK_API_KEY", "DATABASE_URL", "AUTH_SECRET", "SKIP_ENV_VALIDATION"]) vi.stubEnv(key, undefined)
  vi.resetModules()
  const clients = await import("../lib/ai/client")
  expect(() => clients.getAnthropicClient()).toThrow("ANTHROPIC_API_KEY is not set")
  expect(() => clients.getOpenAIClient()).toThrow("OPENAI_API_KEY is not set")
  expect(() => clients.getDeepSeekClient()).toThrow("DEEPSEEK_API_KEY is not set")
})

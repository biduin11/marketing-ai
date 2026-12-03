import { afterEach, expect, it, vi } from "vitest"
import { isProviderConfigured, requireProvider, AI_NOT_CONFIGURED } from "../lib/ai/provider-config"

afterEach(() => vi.unstubAllEnvs())

it("rejects absent and whitespace-only credentials before dispatch", () => {
  vi.stubEnv("ANTHROPIC_API_KEY", undefined)
  vi.stubEnv("OPENAI_API_KEY", "   ")
  expect(isProviderConfigured("anthropic")).toBe(false)
  expect(() => requireProvider("openai")).toThrow(AI_NOT_CONFIGURED)
})

it("accepts configured credentials without exposing their value", () => {
  vi.stubEnv("CLAUDEHUB_API_KEY", "test-only")
  expect(isProviderConfigured("claudehub")).toBe(true)
  expect(() => requireProvider("claudehub")).not.toThrow()
})

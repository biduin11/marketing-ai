import { expect, it } from "vitest"
import { AI_TASKS, resolveTaskConfig, type AITask } from "../lib/ai/models"

it("routes standard report generation to the provider's replacement for the retired mini model", () => {
  expect(resolveTaskConfig("REPORT", "FREE")).toMatchObject({ provider: "openai", model: "gpt-6-luna" })
  expect(resolveTaskConfig("REPORT", "PRO")).toMatchObject({ provider: "openai", model: "gpt-6-luna" })
})

it.each(["CJM", "AUDIENCE", "PRODUCT", "BRIEFS", "EXPRESS_AUDIT"] as const)(
  "routes MAX %s to the GPT Team/Plus model supported by the Responses client",
  (task) => {
    expect(resolveTaskConfig(task, "MAX")).toMatchObject({ provider: "openai", model: "gpt-6.1-sol" })
  }
)

it("routes configured Anthropic tasks to models listed by the configured provider", () => {
  for (const task of Object.keys(AI_TASKS) as AITask[]) {
    for (const plan of ["FREE", "PRO", "MAX"] as const) {
      if (!AI_TASKS[task].byPlan[plan]) continue
      const config = resolveTaskConfig(task, plan)
      if (config.provider === "anthropic") {
        const model = task === "BUSINESS_RESEARCH"
          ? (plan === "FREE" ? "claude-haiku-4-5" : "claude-sonnet-4-6")
          : (plan === "MAX" ? "claude-opus-4-8" : "claude-sonnet-5")
        expect(config.model).toBe(model)
      }
    }
  }
})

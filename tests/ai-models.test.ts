import { expect, it } from "vitest"
import { AI_TASKS, resolveTaskConfig, type AITask } from "../lib/ai/models"

it("routes standard report generation to the provider's replacement for the retired mini model", () => {
  expect(resolveTaskConfig("REPORT", "FREE")).toMatchObject({ provider: "openai", model: "gpt-6-luna" })
  expect(resolveTaskConfig("REPORT", "PRO")).toMatchObject({ provider: "openai", model: "gpt-6-luna" })
})

it("routes configured Anthropic tasks to models listed by the configured provider", () => {
  for (const task of Object.keys(AI_TASKS) as AITask[]) {
    for (const plan of ["FREE", "PRO", "MAX"] as const) {
      if (!AI_TASKS[task].byPlan[plan]) continue
      const config = resolveTaskConfig(task, plan)
      if (config.provider === "anthropic") {
        expect(config.model).toBe(plan === "MAX" ? "claude-opus-4-8" : "claude-sonnet-5")
      }
    }
  }
})

import { describe, expect, it } from "vitest"
import { createMetricSchema, updateMetricSchema } from "../lib/validations/metric"
import { computeInputHash } from "../lib/services/hash"

const base = { projectId: "clxxxxxxxxxxxxxxxxxxxxxxx", channel: "Test", date: "2026-07-01", spend: 100, revenue: 200, leads: 5, clicks: 20, impressions: 100 }

describe("factual metric input", () => {
  it("distinguishes missing and zero", () => {
    expect(createMetricSchema.parse(base).sales).toBeUndefined()
    expect(createMetricSchema.parse({ ...base, sales: null }).sales).toBeNull()
    expect(updateMetricSchema.parse({ sales: 0 }).sales).toBe(0)
  })
  it("rejects fractional and negative counts", () => {
    expect(updateMetricSchema.safeParse({ visits: -1 }).success).toBe(false)
    expect(updateMetricSchema.safeParse({ newCustomers: 1.5 }).success).toBe(false)
  })
  it("accepts negative gross profit", () => {
    expect(updateMetricSchema.parse({ grossProfit: -10 }).grossProfit).toBe(-10)
  })
  it("hashes dates by value", () => {
    expect(computeInputHash({ date: new Date("2026-07-01") })).not.toBe(computeInputHash({ date: new Date("2026-07-02") }))
  })
})

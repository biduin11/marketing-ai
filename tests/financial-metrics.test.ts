import { describe, expect, it } from "vitest"
import type { Metric } from "@prisma/client"
import { computeFinancialMetrics } from "../lib/services/analytics.service"

const metric = (overrides: Partial<Metric> = {}): Metric => ({
  id: "m", projectId: "p", channel: "Test", date: new Date("2026-07-01"),
  createdAt: new Date(), updatedAt: new Date(), spend: 100, revenue: 500,
  leads: 10, clicks: 50, impressions: 100, sales: 3, visits: 40,
  newCustomers: 2, grossProfit: 250, ...overrides,
})

describe("financial facts", () => {
  it("uses acquisition counts and gross profit, not leads and revenue", () => {
    expect(computeFinancialMetrics([metric()])).toEqual({ cac: 50, romi: 150, roas: 500, roi: null, ltv: null })
  })
  it("does not invent missing facts", () => {
    expect(computeFinancialMetrics([metric({ newCustomers: null, grossProfit: null })])).toEqual({ cac: null, romi: null, roas: 500, roi: null, ltv: null })
  })
  it("distinguishes confirmed zero profit from unknown profit", () => {
    expect(computeFinancialMetrics([metric({ grossProfit: 0 })]).romi).toBe(-100)
  })
  it("does not let visits-only imports invalidate financial facts", () => {
    expect(computeFinancialMetrics([metric(), metric({ channel: "Метрика: direct", spend: 0, revenue: 0, newCustomers: null, grossProfit: null })]).romi).toBe(150)
  })
})

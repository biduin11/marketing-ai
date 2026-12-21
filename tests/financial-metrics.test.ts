import { describe, expect, it } from "vitest"
import type { Metric } from "@prisma/client"
import { computeFinancialMetrics, computeSummary, computeChannelTimeSeries } from "../lib/services/analytics.service"

const metric = (overrides: Partial<Metric> = {}): Metric => ({
  id: "m", projectId: "p", channel: "Test", date: new Date("2026-07-01"),
  createdAt: new Date(), updatedAt: new Date(), spend: 100, revenue: 500,
  leads: 10, clicks: 50, impressions: 100, sales: 3, visits: 40,
  source: "MANUAL", knownFields: ["spend", "revenue", "leads", "clicks", "impressions", "sales", "visits", "newCustomers", "grossProfit"], counterId: null,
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

it("keeps manual sales and profit when visit-only imports coexist, without double-counting visits", () => {
  const imported = metric({ channel: "Метрика: direct", spend: 0, revenue: 0, leads: 0, clicks: 0, impressions: 0, sales: null, newCustomers: null, grossProfit: null, visits: 50 })
  const summary = computeSummary([metric(), imported])
  expect(summary.totalSales).toBe(3)
  expect(summary.totalNewCustomers).toBe(2)
  expect(summary.totalGrossProfit).toBe(250)
  expect(summary.totalVisits).toBeNull()
  expect(computeSummary([imported]).totalVisits).toBe(50)
})

it("supports arbitrary channel names without changing the result prototype", () => {
  const result = computeChannelTimeSeries([metric({ channel: "__proto__" })])
  expect(Object.hasOwn(result, "__proto__")).toBe(true)
  expect(Object.getPrototypeOf(result)).toBe(Object.prototype)
})

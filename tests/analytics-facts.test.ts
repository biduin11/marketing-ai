import { describe, it, expect } from "vitest"
import { FACT_FIELDS, aggregate, ratio, delta, factValue, recordedFields, isImported, isManual, romi, type FactRow } from "../lib/services/analytics-facts"

function row(overrides: Partial<FactRow> = {}): FactRow {
  return { channel: "Авито", date: new Date("2026-12-01"), source: "MANUAL", knownFields: [], counterId: null,
    spend: 0, revenue: 0, leads: 0, clicks: 0, impressions: 0, visits: null, sales: null, newCustomers: null, grossProfit: null, ...overrides }
}
describe("only verified facts", () => {
  it("excludes historic data, even nonzero values", () => {
    const historic = row({ source: null, leads: 42, knownFields: ["leads"] })
    expect(isManual(historic)).toBe(false)
    expect(aggregate([historic], "leads").value).toBeNull()
  })
  it("distinguishes confirmed zero from default zero", () => {
    expect(aggregate([row()], "leads").value).toBeNull()
    expect(aggregate([row({knownFields:["leads"]})], "leads").value).toBe(0)
    expect(recordedFields({ leads: 0, spend: null })).toEqual(["leads"])
  })
  it("never fills missing values, reports partial coverage, and blocks ratios", () => {
    const rows = [row({knownFields:["leads","spend"], leads: 5, spend:100}),row({knownFields:["spend"],spend:30})]
    expect(aggregate(rows,"leads")).toEqual({value:5,recorded:1,total:2})
    expect(ratio(rows,"spend","leads")).toBeNull()
  })
  it("does not turn imported visits into other metrics", () => {
    const imported = row({source:"METRIKA", channel:"Метрика: SEO", counterId:"123", knownFields:[...FACT_FIELDS], visits: 12, clicks: 40})
    expect(isImported(imported)).toBe(true)
    expect(factValue(imported,"visits")).toBe(12)
    expect(factValue(imported,"clicks")).toBeNull()
    expect(isManual(row({channel:" метрика: direct"}))).toBe(false)
  })
  it("does not compare different channel sets or zero baselines", () => {
    const a = row({knownFields:["leads"],leads:4})
    expect(delta([a],[row({knownFields:["leads"]})],"leads")).toBeNull()
    expect(delta([a],[row({knownFields:["leads"],channel:"SEO",leads:2})],"leads")).toBeNull()
    expect(delta([a],[row({knownFields:["leads"],leads:2})],"leads")).toBe(100)
  })
  it("uses gross profit rather than revenue for ROMI", () => {
    expect(romi([row({knownFields:["spend","revenue"],spend:100,revenue:300})])).toBeNull()
    expect(romi([row({knownFields:["spend","grossProfit"],spend:100,grossProfit:250})])).toBe(150)
  })
})

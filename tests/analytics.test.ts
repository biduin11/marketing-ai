import { describe, expect, it } from "vitest"
import {
  computeDelta,
  sumKnown,
  getPreviousRange,
  anomalyCoverage,
} from "../lib/services/analytics.service"

describe("analytics calculations", () => {
  it.each([
    [0, 0, 0],
    [10, 0, 100],
    [120, 100, 20],
    [80, 100, -20],
    [-50, -100, 50],
  ])("computes delta for %s versus %s", (current, previous, expected) => {
    expect(computeDelta(current, previous)).toBe(expected)
  })

  it("builds the adjacent previous date range", () => {
    const from = new Date("2026-07-10T00:00:00.000Z")
    const to = new Date("2026-07-20T00:00:00.000Z")

    expect(getPreviousRange(from, to)).toEqual({
      from: new Date("2026-06-29T23:59:59.999Z"),
      to: new Date("2026-07-09T23:59:59.999Z"),
    })
  })
})

describe("factual totals", () => {
  it("does not substitute zero for unknown values", () => {
    expect(sumKnown([10, null])).toBeNull()
    expect(sumKnown([])).toBeNull()
    expect(sumKnown([0, 0])).toBe(0)
    expect(sumKnown([10, 5])).toBe(15)
  })
})

it("requires ten completed days from the same non-imported channel", () => {
  const now = new Date("2026-07-20T12:00:00Z")
  type Metric = Parameters<typeof anomalyCoverage>[0][number]
  const rows = Array.from({ length: 10 }, (_, i) => ({
    channel: "Test", date: new Date(Date.UTC(2026, 6, 10 + i)),
  } as Metric))
  expect(anomalyCoverage(rows.slice(0, 9), now)).toBe(0)
  expect(anomalyCoverage(rows, now)).toBe(1)
  expect(anomalyCoverage(rows.map(r => ({ ...r, channel: "Метрика: Test" })), now)).toBe(0)
})

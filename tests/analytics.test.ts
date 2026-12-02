import { describe, expect, it } from "vitest"
import {
  computeDelta,
  sumKnown,
  getPreviousRange,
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

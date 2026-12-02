import { describe, expect, it } from "vitest"
import { parseDailyVisits } from "../lib/services/metrika-daily"

describe("daily Metrika import", () => {
  const row = (date: string, visits: number) => ({ dimensions: [{ name: date }, { name: "Переходы из рекламы", id: "ad" }], metrics: [visits] })
  it("keeps individual dates, combines duplicate keys and separates manual channels", () => {
    expect(parseDailyVisits([row("2026-07-01", 3), row("2026-07-02", 5), row("2026-07-01", 2)], "2026-07-01", "2026-07-02")).toEqual([
      { date: "2026-07-01", channel: "Метрика: Рекламный трафик", visits: 5 },
      { date: "2026-07-02", channel: "Метрика: Рекламный трафик", visits: 5 },
    ])
  })
  it("rejects malformed or out-of-period rows", () => {
    expect(() => parseDailyVisits([row("2026-06-30", 5)], "2026-07-01", "2026-07-02")).toThrow()
    expect(() => parseDailyVisits([row("2026-07-01", -1)], "2026-07-01", "2026-07-02")).toThrow()
  })
})

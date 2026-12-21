import { afterEach, describe, expect, it, vi } from "vitest"
import { fetchMetrikaReport } from "../lib/services/metrika-report"

const token = "test-token-only"
function report(totals: Array<number | null>, data: unknown[] = [], extra: object = {}) {
  return Response.json({
    query: { date1: "2026-11-22", date2: "2026-12-21" },
    totals, data, sampled: false, ...extra,
  })
}

afterEach(() => vi.unstubAllGlobals())

describe("live Metrika report", () => {
  it("uses the requested counter and period, authenticates only in a header, and keeps goals separate from sales", async () => {
    const fetchMock = vi.fn(async (raw: string, init: RequestInit) => {
      const url = new URL(raw)
      expect(url.origin).toBe("https://api-metrika.yandex.net")
      expect(init.headers).toMatchObject({ Authorization: "OAuth " + token })
      expect(init.redirect).toBe("error")
      expect(init.cache).toBe("no-store")
      expect(raw).not.toContain(token)
      if (url.pathname.endsWith("/goals")) return Response.json({ goals: [{ id: 44, name: "Форма заявки" }] })
      expect(url.searchParams.get("ids")).toBe("123456")
      expect(url.searchParams.get("date1")).toBe("29daysAgo")
      expect(url.searchParams.get("date2")).toBe("today")
      const dimension = url.searchParams.get("dimensions")
      if (dimension) return report([10], [{ dimensions: [{ name: "Группа" }], metrics: [10] }])
      if (url.searchParams.get("metrics")?.includes("goal44")) return report([2, 3, 20])
      return report([10, 8, 15, 0, 1.5, 65])
    })
    vi.stubGlobal("fetch", fetchMock)
    const result = await fetchMetrikaReport("123456", token, 30, "44")
    expect(fetchMock).toHaveBeenCalledTimes(6)
    expect(result.summary).toEqual({ visits: 10, users: 8, pageviews: 15, bounceRate: 0, pageDepth: 1.5, duration: 65 })
    expect(result.conversion).toEqual({ id: "44", name: "Форма заявки", visits: 2, reaches: 3, rate: 20 })
    expect(result.sources).toEqual([{ label: "Группа", visits: 10 }])
    expect(result.warnings).toEqual([])
    expect(JSON.stringify(result)).not.toContain(token)
  })

  it("shows sampling and reports unavailable breakdowns rather than faking zeroes", async () => {
    vi.stubGlobal("fetch", vi.fn(async (raw: string) => {
      const url = new URL(raw)
      if (url.pathname.endsWith("/goals")) return new Response(null, { status: 403 })
      if (url.searchParams.get("dimensions") === "ym:s:deviceCategory") return new Response(null, { status: 429 })
      if (url.searchParams.has("dimensions")) return report([null], [])
      expect(url.searchParams.get("date1")).toBe("89daysAgo")
      return report([0, null, null, null, null, null], [], { sampled: true, sample_share: 0.25 })
    }))
    const result = await fetchMetrikaReport("123456", token, 90)
    expect(result.summary.visits).toBe(0)
    expect(result.summary.users).toBeNull()
    expect(result.devices).toEqual([])
    expect(result.goals).toEqual([])
    expect(result.sampled).toBe(true)
    expect(result.sampleShare).toBe(0.25)
    expect(result.warnings).toHaveLength(2)
  })

  it("rejects denied credentials and malformed main reports", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 401 })))
    await expect(fetchMetrikaReport("123456", token, 7)).rejects.toThrow("Метрика не предоставила доступ")
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ totals: [1], data: [] })))
    await expect(fetchMetrikaReport("123456", token, 7)).rejects.toThrow("неполный набор")
  })

  it("does not fetch metrics for a goal from another counter", async () => {
    const mock = vi.fn(async (raw: string) => {
      const url = new URL(raw)
      if (url.pathname.endsWith("/goals")) return Response.json({ goals: [{ id: 44, name: "Заявка" }] })
      return report([1, 1, 1, 0, 1, 10])
    })
    vi.stubGlobal("fetch", mock)
    const result = await fetchMetrikaReport("123456", token, 7, "55")
    expect(mock).toHaveBeenCalledTimes(5)
    expect(result.conversion).toBeNull()
    expect(result.warnings).toContain("Выбранная цель недоступна для этого счётчика.")
  })
})

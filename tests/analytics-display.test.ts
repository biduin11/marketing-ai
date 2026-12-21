import { expect, it } from "vitest"
import type { Metric } from "@prisma/client"
import { groupByWeek, metricsCsv } from "../lib/analytics-display"

const point = { date: "2026-01-01", sales: 0, leads: 100, clicks: 500, impressions: 800, spend: 3, revenue: 25 }

it("keeps actual sales across a year boundary and preserves zero", () => {
  expect(groupByWeek([point, { ...point, date: "2025-12-31", sales: 4 }, { ...point, date: "2026-01-05" }]))
    .toMatchObject([{ date: "2025-12-29", sales: 4, leads: 200 }, { date: "2026-01-05", sales: 0 }])
})

it("keeps a weekly total unknown when a day has no sales data", () => {
  expect(groupByWeek([point, { ...point, date: "2026-01-04", sales: null }])[0].sales).toBeNull()
})

it("quotes channel names, escapes formulas and distinguishes absent values from zero", () => {
  const metric = { ...point, date: new Date(point.date), channel: '=a;"b"', visits: null, spend: 3.5, source: "MANUAL", knownFields: ["spend","revenue","leads","clicks","impressions","sales"], counterId: null } as Metric
  expect(metricsCsv([metric])).toContain(`2026-01-01;"'=a;""b""";3,5;25;100;500;800;;0;;`)
})

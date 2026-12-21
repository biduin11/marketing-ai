import type { Metric } from "@prisma/client"
import { FACT_FIELDS, factValue, isManual } from "@/lib/services/analytics-facts"
import type { TimeSeriesPoint } from "@/lib/services/analytics.service"

// Metric dates are calendar dates stored as UTC midnight. Start weeks on Monday.
export function groupByWeek(points: TimeSeriesPoint[]): TimeSeriesPoint[] {
  const weeks = new Map<string, TimeSeriesPoint>()
  for (const point of points) {
    const monday = new Date(point.date)
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7)
    const date = monday.toISOString().slice(0, 10)
    const week = weeks.get(date)
    if (!week) {
      weeks.set(date, { ...point, date })
      continue
    }
    for (const key of ["spend", "revenue", "clicks", "leads", "impressions"] as const) {
      week[key] += point[key]
    }
    week.sales = week.sales == null || point.sales == null ? null : week.sales + point.sales
  }
  return [...weeks.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export function metricsCsv(metrics: Metric[]) {
  const rows = metrics.filter(isManual).map(m => {
    const channel = m.channel.replace(/[\r\n]/g, " ").replace(/"/g, '""')
    const safeChannel = /^\s*[=+@-]/.test(channel) ? "'" + channel : channel
    return [new Date(m.date).toISOString().slice(0, 10), '"' + safeChannel + '"',
      ...FACT_FIELDS.map(field => factValue(m, field)), 'Ручной ввод']
      .map(value => typeof value === "number" ? String(value).replace(".", ",") : value).join(";")
  })
  return "\uFEFFДата;Канал;Расходы;Выручка;Лиды;Клики;Показы;Визиты;Продажи;Новые клиенты;Валовая прибыль до рекламы;Источник\r\n" + rows.join("\r\n")
}

export function downloadFile(name: string, text: string, type: string) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

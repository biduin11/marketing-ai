import type { Metric } from "@prisma/client"

export interface MetricSummary {
  totalSpend: number
  totalRevenue: number
  totalLeads: number
  totalClicks: number
  totalImpressions: number
  totalSales: number | null
  totalVisits: number | null
  totalNewCustomers: number | null
  totalGrossProfit: number | null
  finance: FinancialMetrics
  roi: number
  romi: number
  cac: number
  cpl: number
  cpc: number
  cpm: number
  ltv: number
}

export interface ChannelMetrics {
  channel: string
  spend: number
  revenue: number
  leads: number
  clicks: number
  impressions: number
  roi: number
  romi: number
  cpl: number
  cpc: number
  cpm: number
  ctr: number
  sales: number | null
  visits: number | null
  finance: FinancialMetrics
}

export interface TimeSeriesPoint {
  sales: number | null
  date: string
  spend: number
  revenue: number
  clicks: number
  leads: number
  impressions: number
}

export interface FunnelStep {
  label: string
  value: number | null
  rate?: string
  isCurrency?: boolean
}

function safeDiv(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : numerator / denominator
}

function calcRoi(spend: number, revenue: number): number {
  return spend === 0 ? 0 : ((revenue - spend) / spend) * 100
}

// A total is known only if every contributing row supplies the fact.
export function sumKnown(values: (number | null | undefined)[]): number | null {
  if (!values.length || values.some(v => v == null)) return null
  return values.reduce<number>((sum, v) => sum + (v ?? 0), 0)
}

export interface FinancialMetrics {
  cac: number | null
  romi: number | null
  roas: number | null
  roi: null
  ltv: null
}

/** Marketing spend is the recorded acquisition-cost proxy, not total business costs.
 * Exclude visit-only imported rows from financial coverage; never infer profit from revenue.
 */
export function computeFinancialMetrics(metrics: Metric[]): FinancialMetrics {
  const rows = metrics.filter(m => !m.channel.startsWith("Метрика: "))
  const spend = rows.reduce((sum, m) => sum + m.spend, 0)
  const revenue = rows.reduce((sum, m) => sum + m.revenue, 0)
  const customers = sumKnown(rows.map(m => m.newCustomers))
  const profit = sumKnown(rows.map(m => m.grossProfit))
  return {
    cac: customers != null && customers > 0 ? spend / customers : null,
    romi: spend > 0 && profit != null ? (profit - spend) / spend * 100 : null,
    roas: spend > 0 ? revenue / spend * 100 : null,
    roi: null,
    ltv: null,
  }
}

export function computeSummary(metrics: Metric[]): MetricSummary {
  const manual = metrics.filter(m => !m.channel.startsWith("Метрика: "))
  const imported = metrics.filter(m => m.channel.startsWith("Метрика: "))
  const totalSpend = metrics.reduce((s, m) => s + m.spend, 0)
  const totalRevenue = metrics.reduce((s, m) => s + m.revenue, 0)
  const totalLeads = metrics.reduce((s, m) => s + m.leads, 0)
  const totalClicks = metrics.reduce((s, m) => s + m.clicks, 0)
  const totalImpressions = metrics.reduce((s, m) => s + m.impressions, 0)

  return {
    totalSpend,
    totalRevenue,
    totalLeads,
    totalClicks,
    totalImpressions,
    totalSales: sumKnown(manual.map(m => m.sales)),
    // Mixed visit sources may overlap or cover different channels. Do not combine without reconciliation.
    totalVisits: imported.length && manual.length ? null : sumKnown(metrics.map(m => m.visits)),
    totalNewCustomers: sumKnown(manual.map(m => m.newCustomers)),
    totalGrossProfit: sumKnown(manual.map(m => m.grossProfit)),
    finance: computeFinancialMetrics(metrics),
    roi: calcRoi(totalSpend, totalRevenue),
    romi: calcRoi(totalSpend, totalRevenue),
    cac: safeDiv(totalSpend, totalLeads),
    cpl: safeDiv(totalSpend, totalLeads),
    cpc: safeDiv(totalSpend, totalClicks),
    cpm: safeDiv(totalSpend, totalImpressions) * 1000,
    ltv: safeDiv(totalRevenue, totalLeads),
  }
}

export function computeChannelBreakdown(metrics: Metric[]): ChannelMetrics[] {
  const map = new Map<string, Metric[]>()
  for (const m of metrics) {
    const arr = map.get(m.channel) ?? []
    arr.push(m)
    map.set(m.channel, arr)
  }

  return Array.from(map.entries())
    .map(([channel, rows]) => {
      const spend = rows.reduce((s, r) => s + r.spend, 0)
      const revenue = rows.reduce((s, r) => s + r.revenue, 0)
      const leads = rows.reduce((s, r) => s + r.leads, 0)
      const clicks = rows.reduce((s, r) => s + r.clicks, 0)
      const impressions = rows.reduce((s, r) => s + r.impressions, 0)
      return {
        channel,
        spend,
        revenue,
        leads,
        clicks,
        impressions,
        roi: calcRoi(spend, revenue),
        romi: calcRoi(spend, revenue),
        cpl: safeDiv(spend, leads),
        cpc: safeDiv(spend, clicks),
        cpm: safeDiv(spend, impressions) * 1000,
        ctr: impressions > 0 ? safeDiv(clicks, impressions) * 100 : 0,
        sales: sumKnown(rows.map(r => r.sales)),
        visits: sumKnown(rows.map(r => r.visits)),
        finance: computeFinancialMetrics(rows),
      }
    })
    .sort((a, b) => (b.finance.romi ?? -Infinity) - (a.finance.romi ?? -Infinity))
}

export function computeTimeSeries(metrics: Metric[]): TimeSeriesPoint[] {
  const map = new Map<string, { spend: number; revenue: number; clicks: number; leads: number; impressions: number; sales: number | null }>()
  for (const m of metrics) {
    const key = m.date instanceof Date
      ? m.date.toISOString().slice(0, 10)
      : String(m.date).slice(0, 10)
    const existing = map.get(key) ?? { spend: 0, revenue: 0, clicks: 0, leads: 0, impressions: 0, sales: 0 }
    map.set(key, {
      sales: existing.sales == null || m.sales == null ? null : existing.sales + m.sales,
      spend: existing.spend + m.spend,
      revenue: existing.revenue + m.revenue,
      clicks: existing.clicks + m.clicks,
      leads: existing.leads + m.leads,
      impressions: existing.impressions + m.impressions,
    })
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({ date, ...v }))
}

export function computeFunnel(summary: MetricSummary): FunnelStep[] {
  const visitors = summary.totalVisits
  const sales = summary.totalSales
  const imp = summary.totalImpressions
  return [
    { label: "Показы", value: imp },
    {
      label: "Клики",
      value: summary.totalClicks,
      rate: imp > 0 ? `${((summary.totalClicks / imp) * 100).toFixed(2)}%` : undefined,
    },
    {
      label: "Визиты",
      value: visitors,
      rate: visitors != null && summary.totalClicks > 0 ? `${((visitors / summary.totalClicks) * 100).toFixed(2)}%` : undefined,
    },
    {
      label: "Лиды",
      value: summary.totalLeads,
      rate: visitors != null && visitors > 0 ? `${((summary.totalLeads / visitors) * 100).toFixed(2)}%` : undefined,
    },
    {
      label: "Продажи",
      value: sales,
      rate: sales != null && summary.totalLeads > 0 ? `${((sales / summary.totalLeads) * 100).toFixed(2)}%` : undefined,
    },
    {
      label: "Выручка",
      value: summary.totalRevenue,
      isCurrency: true,
      rate: sales != null && sales > 0 ? `${Math.round(summary.totalRevenue / sales).toLocaleString("ru-RU")} ₽` : undefined,
    },
  ]
}

export interface AttributionData {
  channel: string
  revenueShare: number
  leadsShare: number
  revenue: number
  leads: number
}

export function computeChannelTimeSeries(metrics: Metric[]): Record<string, TimeSeriesPoint[]> {
  const byChannel = new Map<string, Metric[]>()
  for (const m of metrics) {
    const arr = byChannel.get(m.channel) ?? []
    arr.push(m)
    byChannel.set(m.channel, arr)
  }
  return Object.fromEntries([...byChannel].map(([channel, rows]) => [channel, computeTimeSeries(rows)]))
}

export function computeAttribution(channels: ChannelMetrics[]): AttributionData[] {
  const totalRevenue = channels.reduce((s, c) => s + c.revenue, 0)
  const totalLeads = channels.reduce((s, c) => s + c.leads, 0)
  return channels
    .map((c) => ({
      channel: c.channel,
      revenueShare: totalRevenue > 0 ? (c.revenue / totalRevenue) * 100 : 0,
      leadsShare: totalLeads > 0 ? (c.leads / totalLeads) * 100 : 0,
      revenue: c.revenue,
      leads: c.leads,
    }))
    .sort((a, b) => b.revenueShare - a.revenueShare)
}

export function computeHealthScore(summary: MetricSummary, channels: ChannelMetrics[]): number {
  let score = 40
  const romi = summary.finance.romi
  if (romi != null) {
    if (romi > 500) score += 25
    else if (romi > 200) score += 15
    else if (romi > 0) score += 5
    else if (romi < 0) score -= 10
  }
  if (summary.cpl > 0 && summary.cpl < 500) score += 15
  else if (summary.cpl > 0 && summary.cpl < 2000) score += 7
  if (channels.length >= 4) score += 10
  else if (channels.length >= 2) score += 5
  if (summary.totalLeads > 200) score += 10
  else if (summary.totalLeads > 50) score += 5
  return Math.min(100, Math.max(0, score))
}

export interface AnomalyItem {
  channel: string
  metric: "CPL" | "Лиды/день" | "Расходы/день"
  delta: number
  current: number
  previous: number
  direction: "up" | "down"
  severity: "critical" | "warning" | "positive"
}

// Use completed UTC calendar days, matching the stored daily metric dates.
function anomalyWindows(metrics: Metric[], now: Date) {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const day = 86_400_000
  const recentFrom = new Date(today.getTime() - 3 * day)
  const baselineFrom = new Date(today.getTime() - 10 * day)
  const groups = new Map<string, { r: Metric[]; b: Metric[] }>()
  for (const m of metrics) {
    if (m.channel.startsWith("Метрика: ")) continue
    const d = new Date(m.date)
    if (d < baselineFrom || d >= today || !Number.isFinite(d.getTime())) continue
    const group = groups.get(m.channel) ?? { r: [], b: [] }
    if (d >= recentFrom) group.r.push(m)
    else group.b.push(m)
    groups.set(m.channel, group)
  }
  const days = (rows: Metric[]) => new Set(rows.map(m => new Date(m.date).toISOString().slice(0, 10))).size
  return [...groups.entries()].filter(([, { r, b }]) => days(r) === 3 && days(b) === 7)
}

export function anomalyCoverage(metrics: Metric[], now = new Date()): number {
  return anomalyWindows(metrics, now).length
}

export function computeAnomalies(metrics: Metric[]): AnomalyItem[] {
  const anomalies: AnomalyItem[] = []
  const THRESHOLD = 25
  for (const [channel, { r, b }] of anomalyWindows(metrics, new Date())) {
    const rSpend = r.reduce((s, m) => s + m.spend, 0)
    const bSpend = b.reduce((s, m) => s + m.spend, 0)
    const rLeads = r.reduce((s, m) => s + m.leads, 0)
    const bLeads = b.reduce((s, m) => s + m.leads, 0)

    const rCpl = rLeads > 0 ? rSpend / rLeads : 0
    const bCpl = bLeads > 0 ? bSpend / bLeads : 0
    if (bCpl > 0 && rCpl > 0) {
      const delta = ((rCpl - bCpl) / bCpl) * 100
      if (Math.abs(delta) >= THRESHOLD) {
        anomalies.push({
          channel, metric: "CPL", delta,
          current: rCpl, previous: bCpl,
          direction: delta > 0 ? "up" : "down",
          severity: delta > 0 ? (delta > 50 ? "critical" : "warning") : "positive",
        })
      }
    }

    const rLeadsDay = rLeads / 3
    const bLeadsDay = bLeads / 7
    if (bLeadsDay > 0) {
      const delta = ((rLeadsDay - bLeadsDay) / bLeadsDay) * 100
      if (Math.abs(delta) >= THRESHOLD) {
        anomalies.push({
          channel, metric: "Лиды/день", delta,
          current: rLeadsDay, previous: bLeadsDay,
          direction: delta > 0 ? "up" : "down",
          severity: delta > 0 ? "positive" : (delta < -50 ? "critical" : "warning"),
        })
      }
    }

    const rSpendDay = rSpend / 3
    const bSpendDay = bSpend / 7
    if (bSpendDay > 0) {
      const delta = ((rSpendDay - bSpendDay) / bSpendDay) * 100
      if (Math.abs(delta) >= 40) {
        anomalies.push({
          channel, metric: "Расходы/день", delta,
          current: rSpendDay, previous: bSpendDay,
          direction: delta > 0 ? "up" : "down",
          severity: "warning",
        })
      }
    }
  }

  const severityOrder: Record<AnomalyItem["severity"], number> = { critical: 0, warning: 1, positive: 2 }
  return anomalies
    .sort((a, b) => {
      const sd = severityOrder[a.severity] - severityOrder[b.severity]
      return sd !== 0 ? sd : Math.abs(b.delta) - Math.abs(a.delta)
    })
    .slice(0, 4)
}

export function computeDelta(current: number, previous: number): number {
  if (previous === 0) return current === 0 ? 0 : 100
  return ((current - previous) / Math.abs(previous)) * 100
}

export function filterByRange(metrics: Metric[], from: Date, to: Date): Metric[] {
  return metrics.filter((m) => {
    const d = m.date instanceof Date ? m.date : new Date(m.date)
    return d >= from && d <= to
  })
}

export function getPreviousRange(from: Date, to: Date): { from: Date; to: Date } {
  const duration = Math.max(1, to.getTime() - from.getTime() + 1)
  return {
    from: new Date(from.getTime() - duration),
    to: new Date(from.getTime() - 1),
  }
}

export type ComparisonPeriod = "month" | "week" | "quarter" | "year"

function startOfWeekMonday(d: Date): Date {
  const day = d.getDay()
  const diff = (day + 6) % 7
  const result = new Date(d)
  result.setDate(d.getDate() - diff)
  result.setHours(0, 0, 0, 0)
  return result
}

function endOfDay(d: Date): Date {
  const result = new Date(d)
  result.setHours(23, 59, 59, 999)
  return result
}

function monthRange(year: number, month: number): { from: Date; to: Date } {
  return {
    from: new Date(year, month, 1),
    to: endOfDay(new Date(year, month + 1, 0)),
  }
}

/** Returns the [from, to] range for `period` anchored on `now`, plus the equivalent immediately-preceding period. */
export function getComparisonRanges(
  period: ComparisonPeriod,
  now: Date = new Date()
): { current: { from: Date; to: Date }; previous: { from: Date; to: Date } } {
  switch (period) {
    case "week": {
      const from = startOfWeekMonday(now)
      const to = endOfDay(new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6))
      const prevFrom = new Date(from.getFullYear(), from.getMonth(), from.getDate() - 7)
      const prevTo = endOfDay(new Date(from.getFullYear(), from.getMonth(), from.getDate() - 1))
      return { current: { from, to }, previous: { from: prevFrom, to: prevTo } }
    }
    case "quarter": {
      const q = Math.floor(now.getMonth() / 3)
      const from = new Date(now.getFullYear(), q * 3, 1)
      const to = endOfDay(new Date(now.getFullYear(), q * 3 + 3, 0))
      const prevFrom = new Date(now.getFullYear(), q * 3 - 3, 1)
      const prevTo = endOfDay(new Date(from.getTime() - 1))
      return { current: { from, to }, previous: { from: prevFrom, to: prevTo } }
    }
    case "year": {
      const from = new Date(now.getFullYear(), 0, 1)
      const to = endOfDay(new Date(now.getFullYear(), 11, 31))
      const prevFrom = new Date(now.getFullYear() - 1, 0, 1)
      const prevTo = endOfDay(new Date(now.getFullYear() - 1, 11, 31))
      return { current: { from, to }, previous: { from: prevFrom, to: prevTo } }
    }
    case "month":
    default: {
      const current = monthRange(now.getFullYear(), now.getMonth())
      const previous = monthRange(now.getFullYear(), now.getMonth() - 1)
      return { current, previous }
    }
  }
}

export interface ChannelComparisonItem {
  channel: string
  currRoi: number | null
  prevRoi: number | null
}

export function computeChannelComparison(
  current: ChannelMetrics[],
  previous: ChannelMetrics[]
): ChannelComparisonItem[] {
  const prevMap = new Map(previous.map(c => [c.channel, c.finance.romi]))
  return current.map(c => ({
    channel: c.channel,
    currRoi: c.finance.romi,
    prevRoi: prevMap.get(c.channel) ?? null,
  })).sort((a, b) => (b.currRoi ?? -Infinity) - (a.currRoi ?? -Infinity))
}

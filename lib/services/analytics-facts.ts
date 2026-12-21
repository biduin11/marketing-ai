// Explicit source and field-level provenance. An empty field is not a recorded zero.
export const FACT_FIELDS = ["spend", "revenue", "leads", "clicks", "impressions", "visits", "sales", "newCustomers", "grossProfit"] as const
export type FactField = typeof FACT_FIELDS[number]
export const LEGACY_REQUIRED_FIELDS = ["spend", "revenue", "leads", "clicks", "impressions"] as const
export const FACT_LABELS: Record<FactField, string> = {
  spend: "Расходы", revenue: "Выручка", leads: "Лиды", clicks: "Клики",
  impressions: "Показы", visits: "Визиты", sales: "Продажи",
  newCustomers: "Новые клиенты", grossProfit: "Валовая прибыль до рекламы",
}
export type FactValues = Partial<Record<FactField, number | null>>
export type FactRow = Record<FactField, number | null> & {
  channel: string
  date: Date | string
  source: string | null
  knownFields: string[]
  counterId: string | null
}
export const isMetrikaChannel = (channel: string) => /^метрика\s*:/iu.test(channel.trim())
export function isManual(row: Pick<FactRow, "source" | "channel">) {
  return row.source === "MANUAL" && !isMetrikaChannel(row.channel)
}
export function isImported(row: Pick<FactRow, "source" | "channel">) {
  return row.source === "METRIKA" || isMetrikaChannel(row.channel)
}
export function factValue(row: FactRow, field: FactField): number | null {
  if (!isManual(row) && !(row.source === "METRIKA" && isMetrikaChannel(row.channel) && !!row.counterId && field === "visits")) return null
  const value = row[field]
  return row.knownFields.includes(field) && typeof value === "number" && Number.isFinite(value) ? value : null
}
export function recordedFields(values: FactValues, previous: string[] = []): FactField[] {
  return FACT_FIELDS.filter(field => values[field] === undefined
    ? previous.includes(field)
    : values[field] !== null && Number.isFinite(values[field]))
}
export type Aggregate = { value: number | null; recorded: number; total: number }
export function aggregate(rows: FactRow[], field: FactField): Aggregate {
  const values = rows.map(row => factValue(row, field)).filter((v): v is number => v !== null)
  return { value: values.length ? values.reduce((a,b) => a+b, 0) : null, recorded: values.length, total: rows.length }
}
export function completeTotal(rows: FactRow[], field: FactField): number | null {
  const a = aggregate(rows, field)
  return a.recorded === a.total ? a.value : null
}
export function ratio(rows: FactRow[], numerator: FactField, denominator: FactField, multiplier = 1): number | null {
  const n = completeTotal(rows, numerator)
  const d = completeTotal(rows, denominator)
  return n === null || d === null || d <= 0 ? null : n / d * multiplier
}
export function romi(rows: FactRow[]): number | null {
  const value = ratio(rows, "grossProfit", "spend", 100)
  return value == null ? null : value - 100
}
export function groupChannels<T extends FactRow>(rows: T[]): [string, T[]][] {
  const map = new Map<string, T[]>()
  for (const row of rows) {
    const group = map.get(row.channel) ?? []
    group.push(row)
    map.set(row.channel, group)
  }
  return [...map.entries()].sort(([a],[b]) => a.localeCompare(b, "ru"))
}
export function delta(current: FactRow[], previous: FactRow[], field: FactField): number | null {
  const a = completeTotal(current, field), b = completeTotal(previous, field)
  const aChannels = [...new Set(current.map(r => r.channel))].sort()
  const bChannels = [...new Set(previous.map(r => r.channel))].sort()
  if (a == null || b == null || b === 0 || JSON.stringify(aChannels) !== JSON.stringify(bChannels)) return null
  return (a - b) / Math.abs(b) * 100
}
export const legacyCalculationFilter = {
  source: "MANUAL",
  knownFields: { hasEvery: [...LEGACY_REQUIRED_FIELDS] },
} as const

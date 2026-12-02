type MetrikaRow = { dimensions: Array<{ name: string; id?: string }>; metrics: number[] }
const SOURCE_LABELS: Record<string, string> = {
  organic: "SEO / Органика",
  direct: "Прямые заходы",
  referral: "Реферальный трафик",
  ad: "Рекламный трафик",
  social: "Социальные сети",
  email: "Email-рассылка",
  messenger: "Мессенджеры",
  internal: "Внутренний переход",
}

export function parseDailyVisits(rows: MetrikaRow[], date1: string, date2: string) {
  const values = new Map<string, { date: string; channel: string; visits: number }>()
  for (const row of rows) {
    const date = row.dimensions[0]?.name
    const source = row.dimensions[1]
    const visits = row.metrics[0]
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < date1 || date > date2 ||
        !source || !Number.isSafeInteger(visits) || visits < 0 || visits > 2147483647) {
      throw new Error("Некорректная дневная статистика Метрики")
    }
    const label = SOURCE_LABELS[source.id ?? source.name] ?? source.name
    // Keep imported data in a separate namespace; do not overwrite manual channels.
    const channel = ("Метрика: " + label).slice(0, 100)
    const key = JSON.stringify([date, channel])
    const total = (values.get(key)?.visits ?? 0) + visits
    if (total > 2147483647) throw new Error("Превышен допустимый объём визитов")
    values.set(key, { date, channel, visits: total })
  }
  return [...values.values()]
}

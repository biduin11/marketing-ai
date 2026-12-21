import { z } from "zod"

const API_ORIGIN = "https://api-metrika.yandex.net"
const valueSchema = z.number().finite().nonnegative().nullable()
const reportSchema = z.object({
  query: z.object({ date1: z.string(), date2: z.string() }).optional(),
  totals: z.array(valueSchema),
  data: z.array(z.object({
    dimensions: z.array(z.object({
      name: z.string().nullable().optional(),
      id: z.union([z.string(), z.number()]).nullable().optional(),
    })),
    metrics: z.array(valueSchema),
  })),
  total_rows: z.number().int().nonnegative().optional(),
  sampled: z.boolean().optional(),
  sample_share: z.number().min(0).max(1).optional(),
})
const goalsSchema = z.object({
  goals: z.array(z.object({
    id: z.number().int().positive(),
    name: z.string(),
  })),
})

type ReportResponse = z.infer<typeof reportSchema>
export type MetrikaPeriod = 7 | 30 | 90
export type MetrikaValue = number | null
export type MetrikaRow = { label: string; visits: MetrikaValue }
export type MetrikaGoal = { id: string; name: string }

export interface MetrikaReport {
  counterId: string
  days: MetrikaPeriod
  dateFrom: string
  dateTo: string
  fetchedAt: string
  summary: {
    visits: MetrikaValue
    users: MetrikaValue
    pageviews: MetrikaValue
    bounceRate: MetrikaValue
    pageDepth: MetrikaValue
    duration: MetrikaValue
  }
  daily: MetrikaRow[]
  sources: MetrikaRow[]
  devices: MetrikaRow[]
  goals: MetrikaGoal[]
  conversion: (MetrikaGoal & {
    visits: MetrikaValue
    reaches: MetrikaValue
    rate: MetrikaValue
  }) | null
  sampled: boolean
  sampleShare: number | null
  warnings: string[]
}

async function request<T>(
  path: string,
  token: string,
  schema: z.ZodType<T>,
  params?: Record<string, string>,
): Promise<T> {
  const url = new URL(path, API_ORIGIN)
  if (params) url.search = new URLSearchParams(params).toString()
  let response: Response
  try {
    response = await fetch(url.toString(), {
      headers: { Authorization: "OAuth " + token, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw new Error("Нет связи с API Яндекс Метрики. Попробуйте позже.")
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error("Метрика не предоставила доступ. Проверьте токен, право metrika:read и доступ к счётчику.")
  }
  if (response.status === 429) throw new Error("Лимит запросов Яндекс Метрики. Попробуйте позже.")
  if (!response.ok) throw new Error("Ошибка API Яндекс Метрики (" + response.status + ").")
  const parsed = schema.safeParse(await response.json().catch(() => null))
  if (!parsed.success) throw new Error("Метрика вернула неизвестный формат данных.")
  return parsed.data
}

const OVERVIEW = [
  "ym:s:visits", "ym:s:users", "ym:s:pageviews",
  "ym:s:bounceRate", "ym:s:pageDepth", "ym:s:avgVisitDurationSeconds",
]

function stats(counterId: string, token: string, days: MetrikaPeriod, metrics: string[], extra: Record<string, string> = {}): Promise<ReportResponse> {
  return request("/stat/v1/data", token, reportSchema, {
    ids: counterId,
    date1: String(days - 1) + "daysAgo",
    date2: "today",
    metrics: metrics.join(","),
    accuracy: "full",
    lang: "ru",
    ...extra,
  })
}

function breakdown(response: ReportResponse | null): MetrikaRow[] {
  return response?.data.map(row => ({
    label: row.dimensions.map(d => d.name ?? d.id ?? "Не определено").join(" / "),
    visits: row.metrics[0] ?? null,
  })) ?? []
}

/** The live report is separate from Metric: visits are not advertising clicks,
 * unique users are not impressions, and reaching a goal is not a confirmed sale.
 */
export async function fetchMetrikaReport(
  counterId: string,
  token: string,
  days: MetrikaPeriod,
  goalId?: string,
): Promise<MetrikaReport> {
  if (!/^[1-9]\d{0,14}$/.test(counterId)) throw new Error("Некорректный ID счётчика.")
  const warnings: string[] = []
  async function optional<T>(name: string, operation: Promise<T>): Promise<T | null> {
    try {
      return await operation
    } catch (error) {
      warnings.push(name + ": " + (error instanceof Error ? error.message : "Нет данных."))
      return null
    }
  }

  const [total, daily, sources, devices, goalList] = await Promise.all([
    stats(counterId, token, days, OVERVIEW),
    optional("Динамика", stats(counterId, token, days, ["ym:s:visits"], {
      dimensions: "ym:s:date", sort: "ym:s:date", limit: "100",
    })),
    optional("Источники", stats(counterId, token, days, ["ym:s:visits"], {
      dimensions: "ym:s:lastTrafficSource", attribution: "last", sort: "-ym:s:visits", limit: "100",
    })),
    optional("Устройства", stats(counterId, token, days, ["ym:s:visits"], {
      dimensions: "ym:s:deviceCategory", sort: "-ym:s:visits", limit: "20",
    })),
    optional("Цели", request("/management/v1/counter/" + counterId + "/goals", token, goalsSchema)),
  ])

  if (total.totals.length !== OVERVIEW.length) throw new Error("Метрика вернула неполный набор показателей.")
  const goals = (goalList?.goals ?? []).map(goal => ({ id: String(goal.id), name: goal.name }))
  const chosen = goalId ? goals.find(goal => goal.id === goalId) : undefined
  if (goalId && !chosen) warnings.push("Выбранная цель недоступна для этого счётчика.")
  const conversionReport = chosen ? await optional("Конверсия", stats(counterId, token, days, [
    "ym:s:goal" + chosen.id + "visits",
    "ym:s:goal" + chosen.id + "reaches",
    "ym:s:goal" + chosen.id + "conversionRate",
  ])) : null
  const responses = [total, daily, sources, devices, conversionReport].filter((r): r is ReportResponse => r !== null)
  for (const [label, report] of [["Динамика", daily], ["Источники", sources], ["Устройства", devices]] as const) {
    if (report?.total_rows != null && report.total_rows > report.data.length) warnings.push(label + ": показаны не все строки.")
  }
  const sampled = responses.some(response => response.sampled === true)
  const shares = responses.filter(response => response.sampled && response.sample_share != null).map(response => response.sample_share!)
  return {
    counterId,
    days,
    dateFrom: total.query?.date1 ?? (String(days) + " дней"),
    dateTo: total.query?.date2 ?? "Сегодня",
    fetchedAt: new Date().toISOString(),
    summary: {
      visits: total.totals[0] ?? null, users: total.totals[1] ?? null,
      pageviews: total.totals[2] ?? null, bounceRate: total.totals[3] ?? null,
      pageDepth: total.totals[4] ?? null, duration: total.totals[5] ?? null,
    },
    daily: breakdown(daily),
    sources: breakdown(sources),
    devices: breakdown(devices),
    goals,
    conversion: chosen && conversionReport ? {
      ...chosen,
      visits: conversionReport.totals[0] ?? null,
      reaches: conversionReport.totals[1] ?? null,
      rate: conversionReport.totals[2] ?? null,
    } : null,
    sampled,
    sampleShare: shares.length ? Math.min(...shares) : null,
    warnings,
  }
}

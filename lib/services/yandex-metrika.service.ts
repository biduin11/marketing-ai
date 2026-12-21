import type { YandexMetrikaIntegration } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { decryptToken } from "@/lib/security/token-crypto"
import { parseDailyVisits } from "@/lib/services/metrika-daily"

const METRIKA_API = "https://api-metrika.yandex.net/stat/v1/data"

interface MetrikaParams {
  counterId: string
  accessToken: string
  date1: string
  date2: string
}

interface MetrikaApiResponse {
  total_rows?: number
  sampled?: boolean
  data: Array<{
    dimensions: Array<{ name: string }>
    metrics: number[]
  }>
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function daysAgo(n: number): Date {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d
}

async function callMetrikaApi(params: MetrikaParams): Promise<MetrikaApiResponse> {
  const url = new URL(METRIKA_API)
  url.searchParams.set("ids", params.counterId)
  url.searchParams.set("date1", params.date1)
  url.searchParams.set("date2", params.date2)
  url.searchParams.set("dimensions", "ym:s:date,ym:s:lastTrafficSource")
  url.searchParams.set("attribution", "last")
  url.searchParams.set(
    "metrics",
    "ym:s:visits"
  )
  url.searchParams.set("lang", "ru")
  url.searchParams.set("limit", "10000")
  url.searchParams.set("accuracy", "full")

  const res = await fetch(url.toString(), {
    headers: { Authorization: `OAuth ${params.accessToken}` },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  })

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new Error("Метрика не предоставила доступ: проверьте OAuth-токен и право metrika:read")
    if (res.status === 429) throw new Error("Лимит запросов Яндекс Метрики. Попробуйте позже.")
    throw new Error(`Ошибка API Метрики (${res.status})`)
  }
  const result = await res.json() as MetrikaApiResponse
  if (!Array.isArray(result.data) || result.sampled || (result.total_rows != null && result.total_rows > result.data.length)) {
    throw new Error("Метрика вернула неполную статистику")
  }
  return result
}

/** Test connection with a real request — used before saving an integration. */
export async function testMetrikaConnection(
  counterId: string,
  accessToken: string
): Promise<void> {
  await callMetrikaApi({
    counterId,
    accessToken,
    date1: isoDate(daysAgo(1)),
    date2: isoDate(new Date()),
  })
}

/** Imports visits by actual day and traffic source. Never maps goals to leads,
 * visits to clicks or users to ad impressions. Existing manual fields stay intact.
 */
export async function syncYandexMetrika(
  integration: YandexMetrikaIntegration
): Promise<{ synced: number }> {
  if (!integration.isActive) throw new Error("Интеграция отключена")
  const accessToken = decryptToken(integration.accessToken)
  const date1 = isoDate(daysAgo(29))
  const date2 = isoDate(new Date())
  const response = await callMetrikaApi({ counterId: integration.counterId, accessToken, date1, date2 })
  const rows = parseDailyVisits(response.data, date1, date2)

  await prisma.$transaction(async tx => {
    const current = await tx.yandexMetrikaIntegration.findUnique({ where: { id: integration.id } })
    if (!current?.isActive || current.counterId !== integration.counterId || current.accessToken !== integration.accessToken) {
      throw new Error("Настройки интеграции изменились во время синхронизации")
    }
    for (const row of rows) {
      const date = new Date(row.date + "T00:00:00.000Z")
      const channel = row.channel
      await tx.metric.upsert({
        where: { projectId_channel_date: { projectId: integration.projectId, channel, date } },
        create: { projectId: integration.projectId, channel, date, visits: row.visits, source: "METRIKA", knownFields: ["visits"], counterId: integration.counterId },
        update: { visits: row.visits, source: "METRIKA", knownFields: ["visits"], counterId: integration.counterId },
      })
    }
    await tx.yandexMetrikaIntegration.update({
      where: { id: integration.id },
      data: { lastSyncAt: new Date(), syncError: null },
    })
  }, { timeout: 60000 })
  return { synced: rows.length }
}

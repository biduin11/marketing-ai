"use client"

import { useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Download, RefreshCw, Settings2 } from "lucide-react"
import type { Metric } from "@prisma/client"
import { Button } from "@/components/ui/button"
import { MetricFormDialog } from "@/components/analytics/metric-form-dialog"
import { MetricsList } from "@/components/analytics/metrics-list"
import { MetrikaTab } from "@/components/analytics/tabs/metrika-tab"
import { FactualAnalytics } from "@/components/analytics/factual-analytics"
import { downloadFile, metricsCsv } from "@/lib/analytics-display"
import { syncNow, type YandexMetrikaIntegrationItem } from "@/lib/actions/yandex-metrika"
import { isManual, isImported } from "@/lib/services/analytics-facts"
import { cn } from "@/lib/utils"

type Tab = "overview" | "metrika" | "content" | "audience" | "channels" | "campaigns" | "conversions" | "attribution" | "comparison" | "ai" | "roi"
const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Обзор" }, { id: "metrika", label: "Яндекс Метрика" },
  { id: "content", label: "Контент" }, { id: "audience", label: "Аудитория" },
  { id: "channels", label: "Каналы" }, { id: "campaigns", label: "Кампании" },
  { id: "conversions", label: "Конверсии" }, { id: "attribution", label: "Атрибуция" },
  { id: "comparison", label: "Сравнение" }, { id: "ai", label: "Рекомендации" },
  { id: "roi", label: "Калькулятор ROI" },
]
const RANGES = [7, 30, 90] as const
function dayKey(date: Date | string) { return new Date(date).toISOString().slice(0, 10) }
function rangeStart(to: string, days: number) {
  const d = new Date(to + "T00:00:00Z")
  d.setUTCDate(d.getUTCDate() - days)
  return dayKey(d)
}
function fmtDate(date: string) { return new Date(date + "T00:00:00Z").toLocaleDateString("ru-RU", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }) }

interface AnalyticsViewProps {
  initialChannel?: string
  initialTab?: Tab
  projectId: string
  metrics: Metric[]
  channels: string[]
  budget: number | null
  conversionRate: number | null
  avgCheck: number | null
  yandexMetrikaIntegration: YandexMetrikaIntegrationItem | null
}

export function AnalyticsView({ initialChannel, initialTab, projectId, metrics, channels, budget, conversionRate, avgCheck, yandexMetrikaIntegration }: AnalyticsViewProps) {
  const router = useRouter()
  const [days, setDays] = useState<7 | 30 | 90>(30)
  const [tab, setTab] = useState<Tab>(initialChannel ? "channels" : initialTab ?? (yandexMetrikaIntegration?.isActive ? "metrika" : "overview"))
  const [editingMetric, setEditingMetric] = useState<Metric | null>(null)
  const [isSyncPending, startSyncTransition] = useTransition()
  const to = dayKey(new Date())
  const from = rangeStart(to, days - 1)
  const prevTo = rangeStart(from, 1)
  const prevFrom = rangeStart(prevTo, days - 1)
  const manual = useMemo(() => metrics.filter(isManual), [metrics])
  const legacy = useMemo(() => metrics.filter(m => !isManual(m) && !isImported(m)), [metrics])
  const importedCount = useMemo(() => metrics.filter(m =>
    m.source === "METRIKA" && isImported(m) && m.counterId === yandexMetrikaIntegration?.counterId && m.knownFields.includes("visits")
  ).length, [metrics, yandexMetrikaIntegration?.counterId])
  const current = manual.filter(m => dayKey(m.date) >= from && dayKey(m.date) <= to)
  const previous = manual.filter(m => dayKey(m.date) >= prevFrom && dayKey(m.date) <= prevTo)
  function handleSync() {
    startSyncTransition(async () => {
      const result = await syncNow(projectId)
      if (!result.success) { toast.error(result.error); return }
      toast.success("Обновлено строк посещаемости за 30 дней: " + result.data.synced)
      router.refresh()
    })
  }
  return <div className="min-w-0 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="font-heading text-h2 text-foreground">Аналитика</h1>
        <p className="text-sm text-muted-foreground">{fmtDate(from)} — {fmtDate(to)}</p>
      </div>
      <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
        <div className="flex w-full overflow-hidden rounded-lg border border-border bg-card sm:w-auto">
          {RANGES.map(n => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}
            className={cn("min-h-11 flex-1 whitespace-nowrap px-3 py-1.5 text-sm sm:min-h-9", days === n ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:bg-muted")}>{n} дней</button>)}
        </div>
        {tab !== "metrika" && <Button variant="outline" size="sm" disabled={!current.length} onClick={() => downloadFile("manual-metrics-" + days + "d.csv", metricsCsv(current), "text/csv")}><Download className="size-3.5" /> CSV</Button>}
        <Link href="/settings#channels" aria-label="Настроить каналы" className="grid size-11 place-items-center rounded-md border bg-card hover:bg-muted sm:size-9"><Settings2 className="size-4" /></Link>
        {tab !== "metrika" && <MetricFormDialog key={editingMetric?.id ?? "new"} projectId={projectId} channels={channels.filter(c => !/^метрика\s*:/iu.test(c.trim()))} editingMetric={editingMetric} onEditClose={() => setEditingMetric(null)} />}
      </div>
    </div>

    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Ручные данные за период</p><p className="mt-1 text-xl font-semibold">{current.length} записей</p></div>
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-xs text-muted-foreground">Яндекс Метрика</p>
        <p className="mt-1 text-sm font-medium">{yandexMetrikaIntegration?.isActive ? "Подключён счётчик № " + yandexMetrikaIntegration.counterId : "Не подключена"}</p>
        {yandexMetrikaIntegration?.isActive && <div className="mt-2 flex flex-wrap items-center gap-3">
          <button type="button" className="text-xs underline" onClick={() => setTab("metrika")}>Отчёт сайта</button>
          <button onClick={handleSync} disabled={isSyncPending} className="flex items-center gap-1 text-xs text-muted-foreground disabled:opacity-50"><RefreshCw className={cn("size-3", isSyncPending && "animate-spin")} />Обновить</button>
          <span className="text-xs text-muted-foreground">{importedCount} сохранённых строк визитов</span>
        </div>}
      </div>
      <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">История без подтверждения</p><p className="mt-1 text-xl font-semibold">{legacy.length} записей</p>{legacy.length > 0 && <button className="mt-1 text-xs underline" onClick={() => setTab("overview")}>Проверить в обзоре</button>}</div>
    </div>
    <div className="hidden flex-wrap gap-x-5 gap-y-1 border-b border-border md:flex">
      {TABS.map(t => <button key={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)} className={cn("shrink-0 pb-2.5 text-sm", tab === t.id ? "border-b-2 border-foreground font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}>{t.label}</button>)}
    </div>
    <select aria-label="Раздел аналитики" value={tab} onChange={e => setTab(e.target.value as Tab)} className="min-h-11 w-full rounded-md border border-input bg-card px-3 md:hidden">{TABS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select>

    {tab === "metrika" ? <MetrikaTab key={projectId + ":" + (yandexMetrikaIntegration?.counterId ?? "")} projectId={projectId} integration={yandexMetrikaIntegration} days={days} /> :
      <FactualAnalytics key={tab} tab={tab} current={current} previous={previous} prevPeriod={fmtDate(prevFrom) + " — " + fmtDate(prevTo)} initialChannel={initialChannel} budget={budget} conversionRate={conversionRate} avgCheck={avgCheck} onMetrika={() => setTab("metrika")} />
    }
    {tab === "overview" && <>
      <MetricsList metrics={manual} onEdit={setEditingMetric} />
      {legacy.length > 0 && <MetricsList metrics={legacy} onEdit={setEditingMetric} unverified />}
    </>}
  </div>
}

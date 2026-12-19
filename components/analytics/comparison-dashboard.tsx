"use client"

import { useMemo, useState, useTransition } from "react"
import type { Metric } from "@prisma/client"
import { Loader2, ChartNoAxesCombined } from "lucide-react"
import {
  computeSummary,
  computeChannelBreakdown,
  computeChannelComparison,
  filterByRange,
  getComparisonRanges,
  type ComparisonPeriod,
} from "@/lib/services/analytics.service"
import { generatePeriodComment } from "@/lib/actions/ai"
import { cn } from "@/lib/utils"

interface ComparisonDashboardProps {
  projectId: string
  metrics: Metric[]
}

const PERIODS: { value: ComparisonPeriod; label: string; comparisonLabel: string }[] = [
  { value: "month", label: "Месяц", comparisonLabel: "Текущий и прошлый месяц" },
  { value: "week", label: "Неделя", comparisonLabel: "Текущая и прошлая неделя" },
  { value: "quarter", label: "Квартал", comparisonLabel: "Текущий и прошлый квартал" },
  { value: "year", label: "Год", comparisonLabel: "Текущий и прошлый год" },
]

interface MetricDef {
  label: string
  key: "spend" | "revenue" | "leads" | "roi" | "cac" | "cpl" | "clicks" | "impressions"
  suffix: string
  invertDelta?: boolean
}

const METRIC_DEFS: MetricDef[] = [
  { label: "Расходы", key: "spend", suffix: " ₽", invertDelta: true },
  { label: "Выручка", key: "revenue", suffix: " ₽" },
  { label: "Лиды", key: "leads", suffix: "" },
  { label: "ROMI", key: "roi", suffix: "%" },
  { label: "CAC", key: "cac", suffix: " ₽", invertDelta: true },
  { label: "CPL", key: "cpl", suffix: " ₽", invertDelta: true },
  { label: "Клики", key: "clicks", suffix: "" },
  { label: "Показы", key: "impressions", suffix: "" },
]

export function ComparisonDashboard({ projectId, metrics }: ComparisonDashboardProps) {
  const [period, setPeriod] = useState<ComparisonPeriod>("month")
  const [aiComment, setAiComment] = useState<string | null>(null)
  const [aiError, setAiError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const periodMeta = PERIODS.find((p) => p.value === period)!

  const { current, previous } = useMemo(() => {
    const ranges = getComparisonRanges(period)
    return {
      current: filterByRange(metrics, ranges.current.from, ranges.current.to),
      previous: filterByRange(metrics, ranges.previous.from, ranges.previous.to),
    }
  }, [metrics, period])

  const currentSummary = useMemo(() => computeSummary(current), [current])
  const previousSummary = useMemo(() => computeSummary(previous), [previous])

  const currentValues = useMemo(
    () => ({
      spend: currentSummary.totalSpend,
      revenue: currentSummary.totalRevenue,
      leads: currentSummary.totalLeads,
      roi: currentSummary.finance.romi,
      cac: currentSummary.finance.cac,
      cpl: Math.round(currentSummary.cpl),
      clicks: currentSummary.totalClicks,
      impressions: currentSummary.totalImpressions,
    }),
    [currentSummary]
  )

  const previousValues = useMemo(
    () => ({
      spend: previousSummary.totalSpend,
      revenue: previousSummary.totalRevenue,
      leads: previousSummary.totalLeads,
      roi: previousSummary.finance.romi,
      cac: previousSummary.finance.cac,
      cpl: Math.round(previousSummary.cpl),
      clicks: previousSummary.totalClicks,
      impressions: previousSummary.totalImpressions,
    }),
    [previousSummary]
  )

  const channelComparison = useMemo(() => {
    const currentChannels = computeChannelBreakdown(current)
    const previousChannels = computeChannelBreakdown(previous)
    return computeChannelComparison(currentChannels, previousChannels)
  }, [current, previous])

  const maxRoi = Math.max(1, ...channelComparison.flatMap((c) => [c.currRoi ?? 0, c.prevRoi ?? 0]))

  const hasPreviousData = previous.length > 0

  function handlePeriodChange(value: ComparisonPeriod) {
    setPeriod(value)
    setAiComment(null)
    setAiError(null)
  }

  function generateComment() {
    setAiError(null)
    startTransition(async () => {
      const result = await generatePeriodComment(projectId, {
        periodLabel: periodMeta.comparisonLabel,
        current: currentValues,
        previous: previousValues,
      })
      if (result.success) {
        setAiComment(result.comment)
      } else {
        setAiError(result.error)
      }
    })
  }

  return (
    <div className="space-y-5">
      {/* Переключатель периода */}
      <div className="flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <button
            aria-pressed={period === p.value}
            key={p.value}
            onClick={() => handlePeriodChange(p.value)}
            className={cn(
              "min-h-11 text-sm px-3 py-2 rounded-lg border transition-all",
              period === p.value
                ? "bg-primary text-primary-foreground border-primary"
                : "border-border text-muted-foreground hover:bg-muted"
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        {periodMeta.comparisonLabel}
      </p>

      {!hasPreviousData && (
        <p className="text-sm text-muted-foreground">Нет данных за предыдущий период</p>
      )}

      {/* Сетка метрик с дельтой */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {METRIC_DEFS.map((m) => {
          const curr = currentValues[m.key]
          const prev = previousValues[m.key]
          const delta = current.length && previous.length && curr != null && prev != null && prev !== 0 ? ((curr - prev) / Math.abs(prev)) * 100 : null
          const isPositive = delta != null && (m.invertDelta ? delta < 0 : delta > 0)

          return (
            <div key={m.key} className="rounded-2xl border border-border bg-card p-4">
              <p className="mb-1 text-xs text-muted-foreground">{m.label}</p>

              <p className="text-xl font-bold tabular-nums text-foreground">
                {current.length && curr != null ? `${curr.toLocaleString("ru-RU", { maximumFractionDigits: 1 })}${m.suffix}` : "—"}
              </p>

              {delta != null && (
                <div className={cn("mt-1 flex items-center gap-1", isPositive ? "text-success" : "text-danger")}>
                  <span className="text-sm">{isPositive ? "↑" : "↓"}</span>
                  <span className="text-xs font-medium">{Math.abs(delta).toFixed(1)}%</span>
                  <span className="text-xs text-muted-foreground">к прошлому периоду</span>
                </div>
              )}

              {previous.length > 0 && prev != null && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Было: {prev.toLocaleString("ru-RU")}
                  {m.suffix}
                </p>
              )}
            </div>
          )
        })}
      </div>

      {/* Сравнение по каналам */}
      <div className="rounded-2xl border border-border bg-card p-6">
        <h2 className="mb-4 text-base font-semibold text-foreground">Сравнение по каналам</h2>

        <div className="space-y-4">
          {channelComparison.map((ch) => {
            const delta = ch.currRoi != null && ch.prevRoi != null && ch.prevRoi !== 0 ? ((ch.currRoi - ch.prevRoi) / Math.abs(ch.prevRoi)) * 100 : null
            const isPositive = delta != null && delta > 0

            return (
              <div key={ch.channel}>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-sm text-foreground">{ch.channel}</span>
                  <div className="flex items-center gap-3">
                    <span className={cn("text-xs font-medium", isPositive ? "text-success" : "text-danger")}>
                      {delta == null ? "—" : `${isPositive ? "↑" : "↓"} ${Math.abs(delta).toFixed(0)}%`}
                    </span>
                    <span className="text-sm font-semibold text-foreground">ROMI {ch.currRoi == null ? "—" : `${ch.currRoi.toFixed(1)}%`}</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-16 shrink-0 text-xs text-muted-foreground">Сейчас</span>
                    <div className="h-2 flex-1 rounded-full bg-muted">
                      <div
                        className="h-2 rounded-full bg-primary"
                        style={{ width: `${Math.max(0, Math.min(((ch.currRoi ?? 0) / maxRoi) * 100, 100))}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-16 shrink-0 text-xs text-muted-foreground">Прошлый</span>
                    <div className="h-2 flex-1 rounded-full bg-muted">
                      <div
                        className="h-2 rounded-full bg-muted-foreground"
                        style={{ width: `${Math.max(0, Math.min(((ch.prevRoi ?? 0) / maxRoi) * 100, 100))}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {channelComparison.length === 0 && (
          <p className="py-4 text-center text-sm text-muted-foreground">Нет данных для сравнения</p>
        )}
      </div>

      {/* AI-комментарий */}
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="mb-3 flex items-center gap-2">

          <h2 className="text-sm font-semibold text-foreground">AI-комментарий</h2>
        </div>

        {aiComment ? (
          <p className="text-sm leading-relaxed text-foreground">{aiComment}</p>
        ) : (
          <div>
            <p className="mb-3 text-sm text-muted-foreground">
              AI проанализирует изменения и объяснит причины
            </p>
            {aiError && <p className="mb-3 text-sm text-danger">{aiError}</p>}
            <button
              onClick={generateComment}
              disabled={isPending || !hasPreviousData || !current.length}
              className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
            >
              {isPending ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Анализирую...
                </>
              ) : (
                <>
                  <ChartNoAxesCombined size={14} /> Объяснить изменения
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

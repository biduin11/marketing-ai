"use client"

import { cn } from "@/lib/utils"
import type { MetricSummary, TimeSeriesPoint } from "@/lib/services/analytics.service"
import { MetricTooltip } from "@/components/shared/metric-tooltip"

interface AnalyticsCardsProps {
  summary: MetricSummary
  deltas: Partial<Record<string, number>>
  timeSeries: TimeSeriesPoint[]
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null
  const max = Math.max(...values)
  const min = Math.min(...values)
  const range = max - min || 1
  const w = 80
  const h = 28
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w
      const y = h - ((v - min) / range) * (h - 4) - 2
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(" ")
  return (
    <svg aria-hidden="true" width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none">
      <polyline
        points={pts}
        stroke={color}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}

function DeltaBadge({ delta, metric }: { delta: number; metric: CardKey }) {
  const neutral = metric === "totalSpend" || delta === 0
  const better = metric === "cpl" ? delta < 0 : delta > 0
  return (
    <span className={cn("font-medium", !neutral && (better ? "text-success" : "text-danger"))}>
      {delta.toLocaleString("ru-RU", { signDisplay: "exceptZero", maximumFractionDigits: 1 })}%
    </span>
  )
}

type CardKey =
  | "totalSpend"
  | "totalImpressions"
  | "totalClicks"
  | "ctr"
  | "totalLeads"
  | "cpl"
  | "sales"
  | "totalRevenue"
  | "romi"

interface CardDef {
  label: string
  key: CardKey
  format: (v: number) => string
  sparkKey: keyof TimeSeriesPoint
  color: string
  formula?: string
  formulaDesc?: string
}

const CARDS: CardDef[] = [
  {
    label: "Расходы",
    key: "totalSpend",
    format: (v) => `${v.toLocaleString("ru-RU", { maximumFractionDigits: 0 })} ₽`,
    sparkKey: "spend",
    color: "var(--color-foreground)",
    formula: "Расходы по всем каналам за период",
    formulaDesc: "Суммарные маркетинговые расходы",
  },
  {
    label: "Показы",
    key: "totalImpressions",
    format: (v) => v.toLocaleString("ru-RU"),
    sparkKey: "impressions",
    color: "var(--color-muted-foreground)",
    formula: "Показы по всем каналам",
    formulaDesc: "Сколько раз показались объявления",
  },
  {
    label: "Клики",
    key: "totalClicks",
    format: (v) => v.toLocaleString("ru-RU"),
    sparkKey: "clicks",
    color: "var(--color-muted-foreground)",
    formula: "Клики по всем каналам",
    formulaDesc: "Сколько раз кликнули по объявлениям",
  },
  {
    label: "CTR",
    key: "ctr",
    format: (v) => `${v.toLocaleString("ru-RU", { maximumFractionDigits: 2 })}%`,
    sparkKey: "clicks",
    color: "var(--color-muted-foreground)",
    formula: "CTR = Клики / Показы × 100%",
    formulaDesc: "Кликабельность — доля показов, ставших кликами",
  },
  {
    label: "Лиды",
    key: "totalLeads",
    format: (v) => v.toLocaleString("ru-RU"),
    sparkKey: "leads",
    color: "var(--color-muted-foreground)",
    formula: "Лиды по всем каналам",
    formulaDesc: "Количество полученных заявок/лидов",
  },
  {
    label: "Стоимость лида (CPL)",
    key: "cpl",
    format: (v) => `${v.toLocaleString("ru-RU", { maximumFractionDigits: 0 })} ₽`,
    sparkKey: "spend",
    color: "var(--color-muted-foreground)",
    formula: "CPL = Расходы / Лиды",
    formulaDesc: "Сколько стоит один лид в среднем",
  },
  {
    label: "Продажи",
    key: "sales",
    format: (v) => v.toLocaleString("ru-RU"),
    sparkKey: "sales",
    color: "var(--color-muted-foreground)",
    formula: "Количество продаж",
    formulaDesc: "Фактические продажи. При неполных данных показатель недоступен",
  },
  {
    label: "Выручка",
    key: "totalRevenue",
    format: (v) => `${v.toLocaleString("ru-RU", { maximumFractionDigits: 0 })} ₽`,
    sparkKey: "revenue",
    color: "var(--color-muted-foreground)",
    formula: "Выручка по всем каналам за период",
    formulaDesc: "Суммарная выручка от маркетинговых активностей",
  },
  {
    label: "ROMI",
    key: "romi",
    format: (v) => `${v.toFixed(0)}%`,
    sparkKey: "revenue",
    color: "var(--color-muted-foreground)",
    formula: "ROMI = (Валовая прибыль до рекламы − маркетинговые расходы) / маркетинговые расходы × 100%",
    formulaDesc: "Возврат на маркетинговые инвестиции",
  },
]

function getValue(summary: MetricSummary, key: CardKey): number | null {
  switch (key) {
    case "romi":
      return summary.finance.romi
    case "sales":
      return summary.totalSales
    case "cpl":
      return summary.totalLeads ? summary.cpl : null
    case "ctr":
      return summary.totalImpressions > 0
        ? (summary.totalClicks / summary.totalImpressions) * 100
        : null
    default:
      return (summary as unknown as Record<string, number>)[key] ?? 0
  }
}

export function AnalyticsCards({
  summary,
  deltas,
  timeSeries,
}: AnalyticsCardsProps) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-3">
      {CARDS.map((card) => {
        const value = getValue(summary, card.key)
        const points = timeSeries.map(p => {
          if (card.key === "ctr") return p.impressions ? p.clicks / p.impressions * 100 : null
          if (card.key === "cpl") return p.leads ? p.spend / p.leads : null
          return p[card.sparkKey]
        })
        const sparkValues = card.key !== "romi" && points.every((p): p is number => typeof p === "number") ? points : []
        const delta = deltas[card.key]

        return (
          <div
            key={card.key}
            className="bg-card px-3 pb-3 pt-1 sm:p-4 last:col-span-full sm:last:col-span-1"
          >
            <div className="mb-1 flex items-center justify-between gap-1">
              <p className="text-xs leading-snug text-muted-foreground">
                {card.label}
              </p>
              {card.formula && (
                <MetricTooltip formula={card.formula} description={card.formulaDesc} />
              )}
            </div>
            <p className="text-base font-semibold leading-tight tabular-nums text-foreground [overflow-wrap:anywhere]">
              {value == null ? "—" : card.format(value)}
            </p>
            {delta != null && (
              <p className="mt-1 text-xs text-muted-foreground">
                <DeltaBadge delta={delta} metric={card.key} /> к прошлому периоду
              </p>
            )}
            {sparkValues.length > 1 && (
              <div className="mt-2">
                <Sparkline values={sparkValues} color={card.color} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

import { ChartNoAxesCombined, TrendingUp, TrendingDown, AlertCircle, CheckCircle2, Zap } from "lucide-react"
import type { ChannelMetrics, MetricSummary } from "@/lib/services/analytics.service"
import { cn } from "@/lib/utils"

interface AiInsightsTabProps {
  summary: MetricSummary
  channels: ChannelMetrics[]
  healthScore: number
}

function fmt(v: number, dec = 0): string {
  return v.toLocaleString("ru-RU", { maximumFractionDigits: dec })
}

interface Insight {
  type: "success" | "warning" | "danger" | "info"
  title: string
  body: string
  metric?: string
}

function generateInsights(summary: MetricSummary, channels: ChannelMetrics[]): Insight[] {
  const insights: Insight[] = []

  const romi = summary.finance.romi
  if (romi == null) {
    insights.push({ type: "info", title: "ROMI недоступен", body: "Добавьте валовую прибыль до маркетинговых расходов и проверьте полноту затрат." })
  } else {
    insights.push({ type: romi < 0 ? "warning" : romi > 0 ? "success" : "info",
      title: romi < 0 ? "Маркетинговые расходы не покрыты" : romi > 0 ? "Положительный ROMI" : "ROMI равен нулю",
      body: "Оценка относится к учтённым маркетинговым расходам и валовой прибыли, а не к чистой прибыли бизнеса.",
      metric: `ROMI ${fmt(romi)}%` })
  }

  // CPL analysis
  if (summary.cpl > 0) {
    const cplStatus = summary.cpl < 300 ? "success" : summary.cpl < 1000 ? "info" : "warning"
    insights.push({
      type: cplStatus,
      title: cplStatus === "success" ? "Низкая стоимость лида" : cplStatus === "info" ? "Стоимость лида в норме" : "Высокая стоимость лида",
      body: `CPL ${fmt(summary.cpl)} ₽. ${cplStatus === "success" ? "Отличный результат — масштабируйте генерацию лидов." : cplStatus === "info" ? "Ищите возможности снизить CPL через улучшение таргетинга." : "Оптимизируйте воронку — улучшите качество трафика и конверсию на сайте."}`,
      metric: `CPL ${fmt(summary.cpl)} ₽`,
    })
  }

  // Best channel
  const best = channels.filter(c => c.finance.romi != null).sort((a, b) => (b.finance.romi ?? 0) - (a.finance.romi ?? 0))[0]
  if (best && best.finance.romi != null && best.finance.romi > 0) {
    insights.push({ type: "success", title: `«${best.channel}» — лучший канал`, body: `ROMI ${fmt(best.finance.romi)}% — наибольший ROMI среди каналов с известными данными. Проверьте качество атрибуции и возможность теста бюджета.`, metric: `ROMI ${fmt(best.finance.romi)}%` })
  }

  // Worst channel
  const worst = channels.find(c => c.finance.romi != null && c.finance.romi < 0)
  if (worst && worst.finance.romi != null) {
    insights.push({ type: "danger", title: `«${worst.channel}» убыточен`, body: `ROMI ${fmt(worst.finance.romi)}% — учтённая валовая прибыль не покрывает маркетинговые расходы. Проверьте данные и экономику канала.`, metric: `ROMI ${fmt(worst.finance.romi)}%` })
  }

  // Channel diversification
  if (channels.length === 1) {
    insights.push({ type: "warning", title: "Монозависимость — риск", body: "Все бюджеты в одном канале — высокий риск. Добавьте 2-3 дополнительных канала для стабильности.", metric: "1 канал" })
  } else if (channels.length >= 5) {
    insights.push({ type: "success", title: "Хорошая диверсификация каналов", body: `${channels.length} активных каналов снижают зависимость от единственного источника трафика.`, metric: `${channels.length} каналов` })
  }

  // Leads volume
  if (summary.totalLeads > 500) {
    insights.push({ type: "success", title: "Высокий объём лидогенерации", body: `${fmt(summary.totalLeads)} лидов — хороший поток. Сосредоточьтесь на качестве квалификации и скорости обработки.`, metric: `${fmt(summary.totalLeads)} лидов` })
  } else if (summary.totalLeads < 20 && summary.totalLeads > 0) {
    insights.push({ type: "warning", title: "Мало лидов", body: `Только ${summary.totalLeads} лидов — недостаточно для стабильного потока продаж. Рекомендуется усиление лидогенерации.`, metric: `${summary.totalLeads} лидов` })
  }

  return insights.slice(0, 6)
}

interface Recommendation {
  priority: "high" | "medium" | "low"
  action: string
  expected: string
  effort: string
}

function generateRecommendations(channels: ChannelMetrics[]): Recommendation[] {
  const recs: Recommendation[] = []
  const best = channels.filter(c => c.finance.romi != null).sort((a, b) => (b.finance.romi ?? 0) - (a.finance.romi ?? 0))[0]
  const worst = [...channels].filter((c) => c.leads > 0).sort((a, b) => b.cpl - a.cpl)[0]
  const lowCtr = channels.find((c) => c.ctr > 0 && c.ctr < 1.5)

  if (best && best.finance.romi != null && best.finance.romi > 0) recs.push({ priority: "high", action: `Проверить масштабирование канала «${best.channel}» контролируемым тестом`, expected: "Оценить изменение ROMI и CAC", effort: "Средние" })
  if (worst && worst.cpl > 0) recs.push({ priority: "high", action: `Снизить CPL в «${worst.channel}» через A/B-тест объявлений`, expected: "Проверить снижение CPL", effort: "Средние" })
  if (lowCtr) recs.push({ priority: "medium", action: `Обновить креативы в «${lowCtr.channel}» — CTR ${lowCtr.ctr.toFixed(2)}%`, expected: "Проверить рост CTR", effort: "Средние" })
  if (channels.length < 4) recs.push({ priority: "medium", action: "Добавить новый канал для диверсификации", expected: "Проверить дополнительный охват", effort: "Высокие" })
  recs.push({ priority: "low", action: "Настроить автоматические отчёты по недельным метрикам", expected: "Сократить ручную работу", effort: "Низкие" })
  return recs.slice(0, 4)
}

const INSIGHT_CFG = {
  success: { icon: CheckCircle2, cls: "border-success/20 bg-success/10", iconCls: "text-success", titleCls: "text-emerald-800" },
  info: { icon: Zap, cls: "border-border bg-muted", iconCls: "text-foreground", titleCls: "text-blue-800" },
  warning: { icon: AlertCircle, cls: "border-warning/20 bg-warning/10", iconCls: "text-warning", titleCls: "text-orange-800" },
  danger: { icon: TrendingDown, cls: "border-danger/20 bg-danger/10", iconCls: "text-danger", titleCls: "text-danger" },
} as const

const PRIORITY_CFG = {
  high: { label: "Высокий", cls: "bg-danger/10 text-danger border-danger/20" },
  medium: { label: "Средний", cls: "bg-warning/10 text-warning border-warning/20" },
  low: { label: "Низкий", cls: "bg-muted text-muted-foreground border-border" },
} as const

export function AiInsightsTab({ summary, channels, healthScore }: AiInsightsTabProps) {
  const insights = generateInsights(summary, channels)
  const recommendations = generateRecommendations(channels)

  const scoreColor = healthScore >= 70 ? "#16a34a" : healthScore >= 40 ? "#d97706" : "#dc2626"
  const scoreLabel = healthScore >= 70 ? "Отлично" : healthScore >= 40 ? "Требует внимания" : "Критично"

  // SVG arc for health gauge
  const r = 52, cx = 64, cy = 64
  const startAngle = -Math.PI * 0.75
  const endAngle = startAngle + (Math.PI * 1.5 * healthScore) / 100
  const x1 = cx + r * Math.cos(startAngle), y1 = cy + r * Math.sin(startAngle)
  const x2 = cx + r * Math.cos(endAngle), y2 = cy + r * Math.sin(endAngle)
  const largeArc = healthScore > 66 ? 1 : 0
  const totalX1 = cx + r * Math.cos(startAngle), totalY1 = cy + r * Math.sin(startAngle)
  const totalEndAngle = startAngle + Math.PI * 1.5
  const totalX2 = cx + r * Math.cos(totalEndAngle), totalY2 = cy + r * Math.sin(totalEndAngle)

  return (
    <div className="space-y-5">
      {/* Health score + insights grid */}
      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        {/* Health gauge */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="mb-1 flex items-center gap-2">
            <ChartNoAxesCombined className="size-4 text-foreground" />
            <p className="text-sm font-medium text-foreground">Здоровье маркетинга</p>
          </div>
          <p className="mb-5 text-xs text-muted-foreground">Условная оценка по доступным данным</p>

          <div className="flex flex-col items-center">
            <svg width={128} height={90} viewBox="0 0 128 90">
              {/* Background arc */}
              <path d={`M ${totalX1} ${totalY1} A ${r} ${r} 0 1 1 ${totalX2} ${totalY2}`} fill="none" stroke="#e5e7eb" strokeWidth="10" strokeLinecap="round" />
              {/* Colored arc */}
              {healthScore > 0 && (
                <path d={`M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`} fill="none" stroke={scoreColor} strokeWidth="10" strokeLinecap="round" />
              )}
              <text x={cx} y={cy + 8} textAnchor="middle" fontSize="22" fontWeight="700" fill={scoreColor}>{healthScore}</text>
              <text x={cx} y={cy + 22} textAnchor="middle" fontSize="10" fill="#6b7280">{scoreLabel}</text>
            </svg>
          </div>

          <div className="mt-4 space-y-2">
            {[
              { label: "ROMI", ok: summary.finance.romi == null ? null : summary.finance.romi > 0 },
              { label: "Диверсификация", ok: channels.length >= 3 },
              { label: "Объём лидов", ok: summary.totalLeads >= 50 },
              { label: "Стоимость лида", ok: summary.cpl > 0 && summary.cpl < 1000 },
            ].map(({ label, ok }) => (
              <div key={label} className="flex items-center gap-2">
                <span className={cn("size-2 shrink-0 rounded-full", ok == null ? "bg-muted-foreground" : ok ? "bg-success" : "bg-danger")} />
                <span className="text-xs text-muted-foreground">{label}</span>
                <span className={cn("ml-auto text-xs font-medium", ok == null ? "text-muted-foreground" : ok ? "text-success" : "text-danger")}>{ok == null ? "Нет данных" : ok ? "OK" : "Внимание"}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Key insights */}
        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">Ключевые наблюдения</p>
          {insights.map((ins, i) => {
            const cfg = INSIGHT_CFG[ins.type]
            const Icon = cfg.icon
            return (
              <div key={i} className={cn("flex gap-3 rounded-xl border p-4", cfg.cls)}>
                <Icon className={cn("mt-0.5 size-4 shrink-0", cfg.iconCls)} />
                <div className="min-w-0">
                  <div className="mb-0.5 flex flex-wrap items-center gap-2">
                    <p className={cn("text-sm font-medium", cfg.titleCls)}>{ins.title}</p>
                    {ins.metric && (
                      <span className="rounded bg-card/60 px-1.5 py-0.5 text-[10px] font-medium text-foreground">{ins.metric}</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{ins.body}</p>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Priority recommendations */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <TrendingUp className="size-4 text-foreground" />
          <p className="text-sm font-medium text-foreground">Приоритетные рекомендации</p>
        </div>
        <div className="space-y-3">
          {recommendations.map((rec, i) => {
            const cfg = PRIORITY_CFG[rec.priority]
            return (
              <div key={i} className="flex items-start gap-3 rounded-xl border border-border p-4">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{rec.action}</p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-medium", cfg.cls)}>{cfg.label} приоритет</span>
                    <span className="rounded border border-success/20 bg-success/10 px-1.5 py-0.5 text-[10px] text-success">Ожидаемый эффект: {rec.expected}</span>
                    <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">Усилия: {rec.effort}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

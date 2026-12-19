import { ChartNoAxesCombined } from "lucide-react"
import type { ChannelMetrics } from "@/lib/services/analytics.service"
import { cn } from "@/lib/utils"
import { Progress } from "@/components/ui/progress"

interface AnalyticsBottomProps {
  channels: ChannelMetrics[]
}

function fmt(v: number, dec = 0): string {
  return v.toLocaleString("ru-RU", { maximumFractionDigits: dec })
}

// --- Top campaigns by ROMI (derived from channel data) ---
function TopCampaigns({ channels }: { channels: ChannelMetrics[] }) {
  const maxRomi = Math.max(...channels.map((c) => c.finance.romi ?? 0), 1)
  const sorted = channels.filter(c => c.finance.romi != null).sort((a, b) => (b.finance.romi ?? -Infinity) - (a.finance.romi ?? -Infinity)).slice(0, 5)

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <p className="mb-4 text-sm font-medium text-foreground">
        Топ каналов по ROMI
      </p>
      {sorted.length === 0 ? (
        <p className="text-xs text-muted-foreground">Нет данных</p>
      ) : (
        <div className="space-y-3">
          {sorted.map((c) => {
            const pct = Math.min(Math.max(0, ((c.finance.romi ?? 0) / maxRomi) * 100), 100)
            return (
              <div key={c.channel}>
                <div className="mb-1 flex items-center justify-between">
                  <span className="max-w-[160px] truncate text-xs text-foreground">
                    {c.channel}
                  </span>
                  <span className="text-xs font-semibold text-success">
                    {c.finance.romi == null ? "—" : `${fmt(c.finance.romi)}%`}
                  </span>
                </div>
                <Progress aria-label={"ROMI относительно лидера, " + c.channel} value={pct} />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// --- Best channels by CTR ---
function BestCtr({ channels }: { channels: ChannelMetrics[] }) {
  const withCtr = channels.filter((c) => c.ctr > 0)
  const maxCtr = Math.max(...withCtr.map((c) => c.ctr), 1)
  const sorted = [...withCtr].sort((a, b) => b.ctr - a.ctr).slice(0, 5)

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <p className="mb-4 text-sm font-medium text-foreground">
        Лучшие каналы по CTR
      </p>
      {sorted.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Нет данных по показам/кликам
        </p>
      ) : (
        <div className="space-y-3">
          {sorted.map((c) => {
            const pct = Math.min((c.ctr / maxCtr) * 100, 100)
            return (
              <div key={c.channel}>
                <div className="mb-1 flex items-center justify-between">
                  <span className="max-w-[160px] truncate text-xs text-foreground">
                    {c.channel}
                  </span>
                  <span className="text-xs font-semibold text-foreground">
                    {c.ctr.toFixed(2)}%
                  </span>
                </div>
                <Progress aria-label={"CTR относительно лидера, " + c.channel} value={pct} barClassName="bg-muted-foreground/50" />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// --- Recent conversions (derived: top channels by leads, formatted as events) ---
function RecentConversions({ channels }: { channels: ChannelMetrics[] }) {
  const events = channels
    .filter((c) => c.leads > 0)
    .sort((a, b) => b.leads - a.leads)
    .slice(0, 5)
    .map((c) => ({ source: c.channel, leads: c.leads }))

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <p className="mb-4 text-sm font-medium text-foreground">
        Лучшие каналы по лидам
      </p>
      {events.length === 0 ? (
        <p className="text-xs text-muted-foreground">Нет данных</p>
      ) : (
        <div className="space-y-3">
          {events.map((e, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-foreground">
                  {e.source}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  за выбранный период
                </p>
              </div>
              <span className="shrink-0 text-xs font-semibold text-foreground">
                {fmt(e.leads)} лидов
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// --- AI Recommendations (computed from data) ---
function AiRecommendations({ channels }: { channels: ChannelMetrics[] }) {
  const recs: { text: string; type: "up" | "down" | "info" }[] = []

  // Best ROMI channel
  const best = channels.filter(c => c.finance.romi != null).sort((a, b) => (b.finance.romi ?? -Infinity) - (a.finance.romi ?? -Infinity))[0]
  if (best && best.finance.romi != null && best.finance.romi > 0) {
    recs.push({
      text: `Проверьте возможность контролируемого теста бюджета канала «${best.channel}» (ROMI ${fmt(best.finance.romi)}%).`,
      type: "up",
    })
  }

  // Worst CPL channel
  const worstCpl = [...channels].filter((c) => c.cpl > 0).sort((a, b) => b.cpl - a.cpl)[0]
  if (worstCpl && channels.some(c => c.cpl > 0 && c.cpl < worstCpl.cpl)) {
    recs.push({
      text: `В канале «${worstCpl.channel}» самая высокая стоимость лида за период — ${fmt(worstCpl.cpl)} ₽.`,
      type: "down",
    })
  }

  // CTR improvement
  const lowCtr = [...channels].filter((c) => c.ctr > 0 && c.ctr < 2).sort((a, b) => a.ctr - b.ctr)[0]
  if (lowCtr) {
    recs.push({
      text: `CTR канала «${lowCtr.channel}» ниже 2% — протестируйте новые объявления для роста кликабельности.`,
      type: "info",
    })
  }

  if (recs.length === 0) {
    recs.push({
      text: "Добавьте данные по нескольким каналам для сравнения показателей.",
      type: "info",
    })
  }

  const typeIcon: Record<"up" | "down" | "info", string> = {
    up: "↑",
    down: "↓",
    info: "•",
  }
  const typeCls: Record<"up" | "down" | "info", string> = {
    up: "bg-success/10 text-success border-success/20",
    down: "bg-danger/10 text-danger border-danger/20",
    info: "bg-muted text-foreground border-border",
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        <ChartNoAxesCombined className="size-4 text-foreground" />
        <p className="text-sm font-medium text-foreground">Рекомендации</p>
      </div>
      <div className="space-y-2.5">
        {recs.map((r, i) => (
          <div
            key={i}
            className={cn(
              "flex gap-2 rounded-lg border p-2.5",
              typeCls[r.type]
            )}
          >
            <span className="mt-0.5 shrink-0 text-xs font-bold">
              {typeIcon[r.type]}
            </span>
            <p className="text-xs leading-relaxed">{r.text}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

export function AnalyticsBottom({ channels }: AnalyticsBottomProps) {
  if (!channels.length) return null
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <TopCampaigns channels={channels} />
      <BestCtr channels={channels} />
      <RecentConversions channels={channels} />
      <AiRecommendations channels={channels} />
    </div>
  )
}

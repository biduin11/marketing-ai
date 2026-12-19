"use client"

import { useMemo, useState } from "react"
import { cn } from "@/lib/utils"

export interface RoiChannelMetric {
  channel: string
  cpl: number
  conversion: number
}

interface RoiCalculatorProps {
  /** Средний CPL по всем каналам за последние 30 дней */
  avgCpl: number
  /** Конверсия лид → продажа, % (из анкеты проекта) */
  estimatedConversion: boolean
  conversionRate: number
  /** Средний чек, ₽ (из анкеты проекта) */
  avgCheck: number
  /** CPL по каждому каналу за последние 30 дней */
  channelMetrics: RoiChannelMetric[]
  /** Есть ли реальные метрики за последние 30 дней */
  hasRealMetrics: boolean
}

function formatRub(value: number): string {
  return `${Math.round(value).toLocaleString("ru-RU")} ₽`
}

export function RoiCalculator({
  avgCpl,
  conversionRate,
  estimatedConversion,
  avgCheck,
  channelMetrics,
  hasRealMetrics,
}: RoiCalculatorProps) {
  const [budget, setBudget] = useState<number>(0)
  const [channel, setChannel] = useState<string>("")

  const selectedCpl = useMemo(() => {
    if (!channel) return avgCpl
    return channelMetrics.find((c) => c.channel === channel)?.cpl ?? avgCpl
  }, [channel, channelMetrics, avgCpl])

  const forecast = useMemo(() => {
    if (budget <= 0 || selectedCpl <= 0) return null
    const leads = budget / selectedCpl
    const sales = (leads * conversionRate) / 100
    const revenue = sales * avgCheck
    const roi = ((revenue - budget) / budget) * 100
    return { leads, sales, revenue, roi }
  }, [budget, selectedCpl, conversionRate, avgCheck])

  // Стоимость привлечения продажи (CPA) — сколько в среднем стоит одна продажа
  // при данном CPL и конверсии. Прибыльность не зависит от размера бюджета
  // (выручка растёт линейно), поэтому именно CPA vs. средний чек — это
  // реальная точка безубыточности юнит-экономики, а не «бюджет для выхода в 0».
  const cpa = conversionRate > 0 ? selectedCpl / (conversionRate / 100) : 0
  const isProfitable = cpa > 0 && avgCheck > 0 && cpa < avgCheck

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <h2 className="mb-1 text-base font-semibold text-foreground">
        Калькулятор окупаемости
      </h2>
      <p className="mb-6 text-xs text-muted-foreground">
        Для прогноза используем стоимость лида за последние 30 дней и данные карточки компании.
      </p>

      {/* Выбор канала */}
      <div className="mb-4">
        <label htmlFor="roi-channel" className="mb-1 block text-xs font-medium text-muted-foreground">
          Канал продвижения
        </label>
        <select id="roi-channel"
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
          className="min-h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus:outline-none"
        >
          <option value="">Все каналы (средние метрики)</option>
          {channelMetrics.map((c) => (
            <option key={c.channel} value={c.channel}>
              {c.channel}
            </option>
          ))}
        </select>
      </div>

      {/* Ввод бюджета */}
      <div className="mb-6">
        <label htmlFor="roi-budget" className="mb-1 block text-xs font-medium text-muted-foreground">
          Планируемый бюджет
        </label>
        <div className="relative">
          <input id="roi-budget"
            type="number"
            min={0}
            value={budget || ""}
            onChange={(e) => setBudget(Number(e.target.value))}
            placeholder="100 000"
            className="min-h-11 w-full rounded-md border border-input bg-card px-3 py-2 pr-8 text-sm text-foreground focus:outline-none"
          />
          <span className="absolute right-3 top-2 text-sm text-muted-foreground">
            ₽
          </span>
        </div>
      </div>

      {/* Результаты */}
      {forecast ? (
        <div className="space-y-3">
          {estimatedConversion && <p className="text-sm text-warning">Для расчёта взята условная конверсия 10%. Укажите свою в карточке компании.</p>}
          {avgCheck <= 0 && <p className="text-sm text-warning">Заполните средний чек в карточке компании для прогноза выручки и ROI.</p>}
          <div className="mb-4 rounded-xl border border-border bg-muted p-3">
            <p className="mb-2 text-xs text-muted-foreground">
              Параметры расчёта
            </p>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <p className="text-muted-foreground">CPL</p>
                <p className="font-semibold text-foreground">
                  {formatRub(selectedCpl)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Конверсия</p>
                <p className="font-semibold text-foreground">
                  {conversionRate}%
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Средний чек</p>
                <p className="font-semibold text-foreground">
                  {avgCheck > 0 ? formatRub(avgCheck) : "—"}
                </p>
              </div>
            </div>
          </div>

          {/* Прогноз */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border p-3">
              <p className="mb-1 text-xs text-muted-foreground">Прогноз лидов</p>
              <p className="text-lg font-bold tabular-nums text-foreground">
                {Math.round(forecast.leads)} лидов
              </p>
            </div>
            <div className="rounded-xl border border-border p-3">
              <p className="mb-1 text-xs text-muted-foreground">Прогноз продаж</p>
              <p className="text-lg font-bold tabular-nums text-foreground">
                {Math.round(forecast.sales)} продаж
              </p>
            </div>
            <div className="rounded-xl border border-border p-3">
              <p className="mb-1 text-xs text-muted-foreground">Прогноз выручки</p>
              <p className="text-lg font-bold tabular-nums text-success">
                {avgCheck > 0 ? formatRub(forecast.revenue) : "—"}
              </p>
            </div>
            <div className="rounded-xl border border-border p-3">
              <p className="mb-1 text-xs text-muted-foreground">Прогноз ROI</p>
              <p
                className={cn(
                  "text-lg font-bold tabular-nums",
                  forecast.roi >= 0 ? "text-success" : "text-danger"
                )}
              >
                {avgCheck > 0 ? Math.round(forecast.roi) + "%" : "—"}
              </p>
            </div>
          </div>

          {/* Юнит-экономика: CPA vs средний чек */}
          {cpa > 0 && avgCheck > 0 && (
            <div className="rounded-xl border border-warning/20 bg-warning/10 p-3">
              <p className="text-xs text-warning">
                Стоимость привлечения продажи (CPA):{" "}
                <span className="font-semibold">{formatRub(cpa)}</span> при
                среднем чеке {formatRub(avgCheck)} —{" "}
                {isProfitable ? "чек выше затрат на привлечение" : "чек не превышает затраты на привлечение"}
              </p>
            </div>
          )}

          {/* Предупреждение если нет реальных данных */}
          {!hasRealMetrics && (
            <div className="rounded-xl border border-border bg-muted p-3">
              <p className="text-xs text-muted-foreground">
                Нет реальных метрик за последние 30 дней. Прогноз основан на
                данных анкеты.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="py-8 text-center text-sm text-muted-foreground">
          {selectedCpl <= 0
            ? "Нет данных для расчёта CPL по этому каналу"
            : "Введите бюджет, чтобы увидеть прогноз"}
        </div>
      )}
    </div>
  )
}

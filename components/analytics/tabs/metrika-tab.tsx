"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Loader2, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getMetrikaReport, type YandexMetrikaIntegrationItem } from "@/lib/actions/yandex-metrika"
import type { MetrikaPeriod, MetrikaReport, MetrikaRow, MetrikaValue } from "@/lib/services/metrika-report"

const formatter = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 })
function fmt(value: MetrikaValue, suffix = ""): string {
  return value == null ? "—" : formatter.format(value) + suffix
}
function duration(value: MetrikaValue): string {
  if (value == null) return "—"
  const seconds = Math.round(value)
  return Math.floor(seconds / 60) + " мин " + seconds % 60 + " сек"
}

function Numbers({ items }: { items: { label: string; value: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      {items.map(item => (
        <div key={item.label} className="min-w-0 rounded-xl border border-border bg-card p-3 sm:p-4">
          <p className="text-xs text-muted-foreground">{item.label}</p>
          <p className="mt-1 break-words text-lg font-semibold tabular-nums text-foreground sm:text-2xl">{item.value}</p>
        </div>
      ))}
    </div>
  )
}

function Breakdown({ title, rows }: { title: string; rows: MetrikaRow[] }) {
  const max = Math.max(1, ...rows.map(r => r.visits ?? 0))
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h3 className="mb-4 text-sm font-semibold text-foreground">{title}</h3>
      {!rows.length ? <p className="text-sm text-muted-foreground">Нет данных для отображения.</p> : (
        <div className="space-y-3">
          {rows.map((row, i) => (
            <div key={row.label + i} className="space-y-1">
              <div className="flex items-start justify-between gap-3 text-xs">
                <span className="min-w-0 break-words text-foreground">{row.label || "Не определено"}</span>
                <span className="shrink-0 font-semibold tabular-nums text-foreground">{fmt(row.visits)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <div className="h-full rounded-full bg-[var(--chart-1)]" style={{ width: (row.visits == null ? 0 : row.visits / max * 100) + "%" }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function Daily({ rows }: { rows: MetrikaRow[] }) {
  const max = Math.max(1, ...rows.map(r => r.visits ?? 0))
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h3 className="mb-4 text-sm font-semibold text-foreground">Визиты по дням</h3>
      {!rows.length ? <p className="text-sm text-muted-foreground">Нет данных для графика.</p> : (
        <>
          <div className="flex h-36 items-stretch gap-0.5 border-b border-border" role="img" aria-label="Динамика визитов за период. Точные значения в таблице ниже.">
            {rows.map((row, i) => (
              <div key={row.label + i} className="flex min-w-0 flex-1 items-end" title={row.label + ": " + fmt(row.visits)}>
                <span className="w-full rounded-t-sm bg-[var(--chart-1)]" style={{ height: (row.visits == null ? 0 : row.visits / max * 100) + "%" }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between gap-2 text-xs text-muted-foreground">
            <span>{rows[0].label}</span><span>{rows[rows.length - 1].label}</span>
          </div>
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer py-2 text-muted-foreground">Таблица по дням</summary>
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-border"><th className="py-2">Дата</th><th className="py-2 text-right">Визиты</th></tr></thead>
              <tbody>{rows.map((row, i) => (
                <tr key={row.label + i} className="border-b border-border">
                  <td className="py-2">{row.label}</td><td className="py-2 text-right tabular-nums">{fmt(row.visits)}</td>
                </tr>
              ))}</tbody>
            </table>
          </details>
        </>
      )}
    </section>
  )
}
interface Props {
  projectId: string
  integration: YandexMetrikaIntegrationItem | null
  days: MetrikaPeriod
}

export function MetrikaTab({ projectId, integration, days }: Props) {
  const [goalId, setGoalId] = useState("")
  const [goals, setGoals] = useState<MetrikaReport["goals"]>([])
  const [result, setResult] = useState<{ key: string; report?: MetrikaReport; error?: string } | null>(null)
  const [revision, setRevision] = useState(0)
  const requestKey = JSON.stringify([projectId, integration?.counterId, days, goalId, revision])
  const isLoading = !!integration?.isActive && result?.key !== requestKey
  const report = result?.key === requestKey ? result.report ?? null : null
  const error = result?.key === requestKey ? result.error ?? null : null

  useEffect(() => {
    if (!integration?.isActive) return
    let active = true
    getMetrikaReport({ projectId, days, goalId: goalId || undefined })
      .then(response => {
        if (!active) return
        if (!response.success) setResult({ key: requestKey, error: response.error })
        else {
          setResult({ key: requestKey, report: response.data })
          setGoals(response.data.goals)
        }
      })
      .catch(() => {
        if (active) setResult({ key: requestKey, error: "Не удалось загрузить отчёт. Повторите попытку." })
      })
    return () => { active = false }
  }, [projectId, integration?.isActive, days, goalId, requestKey])

  if (!integration?.isActive) {
    return (
      <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <h2 className="text-base font-semibold">Яндекс Метрика не подключена</h2>
        <p className="text-sm text-muted-foreground">Укажите счётчик и OAuth-токен проекта в настройках. Здесь появятся реальные визиты, посетители и цели сайта.</p>
        <Link href="/settings" className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground">Подключить Метрику</Link>
      </div>
    )
  }

  return (
    <div className="min-w-0 space-y-4">
      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold">Яндекс Метрика · счётчик {integration.counterId}</h2>
            <p className="mt-1 text-xs text-muted-foreground">Данные получены непосредственно из API счётчика; сегодня — неполный день.</p>
          </div>
          <Button size="sm" variant="outline" disabled={isLoading} onClick={() => setRevision(n => n + 1)}>
            <RefreshCw className="size-3.5" /> Обновить отчёт
          </Button>
        </div>
        <label className="mt-4 block text-xs text-muted-foreground">
          Цель для конверсии
          <select aria-label="Цель для конверсии" value={goalId} disabled={isLoading} onChange={event => setGoalId(event.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground sm:max-w-sm">
            <option value="">Не выбрана</option>
            {goalId && !goals.some(goal => goal.id === goalId) && <option value={goalId}>Цель недоступна</option>}
            {goals.map(goal => <option key={goal.id} value={goal.id}>{goal.name}</option>)}
          </select>
        </label>
        {report && !isLoading && <p className="mt-3 text-xs text-muted-foreground">
          Период: {report.dateFrom} — {report.dateTo} · получено {new Date(report.fetchedAt).toLocaleString("ru-RU")}
        </p>}
      </section>

      {isLoading && <div role="status" className="flex items-center gap-2 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Загружаем данные из Метрики…</div>}
      {error && <div role="alert" className="rounded-xl border border-danger/20 bg-danger/10 p-4 text-sm text-danger">{error} <Link href="/settings" className="underline">Настройки</Link></div>}

      {report && !isLoading && <>
        {report.sampled && <p className="rounded-xl border border-border bg-muted/50 p-3 text-sm text-muted-foreground">
          Метрика использовала выборку. Значения приблизительные{report.sampleShare != null ? " (минимальная доля выборки " + fmt(report.sampleShare * 100, "%") + ")" : ""}.
        </p>}
        {report.warnings.length > 0 && <div role="status" className="rounded-xl border border-border bg-muted/50 p-3 text-xs text-muted-foreground">
          {report.warnings.map((warning, index) => <p key={index}>{warning}</p>)}
        </div>}
        <Numbers items={[
          { label: "Визиты", value: fmt(report.summary.visits) },
          { label: "Уникальные посетители", value: fmt(report.summary.users) },
          { label: "Просмотры страниц", value: fmt(report.summary.pageviews) },
          { label: "Отказы", value: fmt(report.summary.bounceRate, "%") },
          { label: "Глубина просмотра", value: fmt(report.summary.pageDepth) },
          { label: "Средняя длительность", value: duration(report.summary.duration) },
        ]} />
        {report.conversion && <section className="space-y-2">
          <h3 className="text-sm font-semibold">Цель: {report.conversion.name}</h3>
          <Numbers items={[
            { label: "Целевые визиты", value: fmt(report.conversion.visits) },
            { label: "Достижения цели", value: fmt(report.conversion.reaches) },
            { label: "Конверсия визитов", value: fmt(report.conversion.rate, "%") },
          ]} />
          <p className="text-xs text-muted-foreground">Достижения цели определяются настройками счётчика и не равны подтверждённым продажам или лидам CRM.</p>
        </section>}
        <Daily rows={report.daily} />
        <div className="grid gap-4 lg:grid-cols-2">
          <Breakdown title="Источники трафика · последний переход" rows={report.sources} />
          <Breakdown title="Устройства" rows={report.devices} />
        </div>
      </>}
    </div>
  )
}

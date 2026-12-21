"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Pencil, Trash2, Loader2 } from "lucide-react"
import type { Metric } from "@prisma/client"
import { factValue, type FactField } from "@/lib/services/analytics-facts"
import { deleteMetric } from "@/lib/actions/metrics"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"

interface MetricsListProps {
  metrics: Metric[]
  unverified?: boolean
  onEdit: (metric: Metric) => void
}

function formatDate(d: Date | string): string {
  return new Date(d).toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
}

function fmt(v: number): string {
  return v.toLocaleString("ru-RU")
}

export function MetricsList({ metrics, onEdit, unverified = false }: MetricsListProps) {
  const router = useRouter()
  const [confirmMetric, setConfirmMetric] = useState<Metric | null>(null)
  const [loadingDelete, setLoadingDelete] = useState(false)

  function value(metric: Metric, field: FactField, money = false) {
    const n = unverified ? metric[field] : factValue(metric, field)
    return n == null ? "—" : fmt(n) + (money ? " ₽" : "")
  }

  async function handleDelete() {
    if (!confirmMetric) return
    setLoadingDelete(true)
    try {
      const result = await deleteMetric(confirmMetric.id)
      if (!result.success) {
        toast.error(result.error)
        return
      }
      toast.success("Метрика удалена")
      setConfirmMetric(null)
      router.refresh()
    } catch {
      toast.error("Не удалось удалить")
    } finally {
      setLoadingDelete(false)
    }
  }

  return (
    <>
      <div className="rounded-2xl border border-border bg-card shadow-sm">
        <div className="border-b border-border px-5 py-3">
          <p className="text-sm font-semibold text-foreground">{unverified ? "История без подтверждённого источника" : "Подтверждённые ручные записи"}</p>
          {unverified && <p className="mt-1 text-xs text-muted-foreground">Сохранённые старые значения приведены только для сверки, не участвуют ни в одной сводке. Старые нули могли быть подставлены автоматически. Войдите в запись и внесите значения по первичному отчёту.</p>}
        </div>

        {metrics.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Метрик пока нет</p>
        ) : (
          <div role="region" aria-label={unverified ? "Непроверенная история" : "Ручные метрики"} tabIndex={0} className="overflow-x-auto">
            <table className="w-full whitespace-nowrap">
              <thead>
                <tr className="border-b border-border bg-muted">
                  <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Дата</th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Канал</th>
                  <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">Расходы</th>
                  <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">Выручка</th>
                  <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">Лиды</th>
                  <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">Клики</th>
                  <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">Показы</th>
                  <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">Визиты</th>
                  <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">Продажи</th>
                  <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">Новые клиенты</th>
                  <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">Валовая прибыль до рекламы (₽)</th>
                  <th className="w-20 px-4 py-2.5">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[...metrics]
                  .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                  .map((m) => (
                    <tr key={m.id} className="hover:bg-muted">
                      <td className="px-4 py-3 text-sm text-foreground">{formatDate(m.date)}</td>
                      <td className="px-4 py-3 text-sm font-medium text-foreground">{m.channel}</td>
                      <td className="px-4 py-3 text-right text-sm tabular-nums text-foreground">{value(m, "spend", true)}</td>
                      <td className="px-4 py-3 text-right text-sm tabular-nums text-foreground">{value(m, "revenue", true)}</td>
                      <td className="px-4 py-3 text-right text-sm tabular-nums text-foreground">{value(m, "leads")}</td>
                      <td className="px-4 py-3 text-right text-sm tabular-nums text-foreground">{value(m, "clicks")}</td>
                      <td className="px-4 py-3 text-right text-sm tabular-nums text-foreground">{value(m, "impressions")}</td>
                      <td className="px-4 py-3 text-right text-sm tabular-nums text-foreground">{value(m, "visits")}</td>
                      <td className="px-4 py-3 text-right text-sm tabular-nums text-foreground">{value(m, "sales")}</td>
                      <td className="px-4 py-3 text-right text-sm tabular-nums text-foreground">{value(m, "newCustomers")}</td>
                      <td className="px-4 py-3 text-right text-sm tabular-nums text-foreground">{value(m, "grossProfit", true)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => onEdit(m)}
                            className="grid size-11 place-items-center rounded-md sm:size-9 text-muted-foreground transition-colors hover:bg-border hover:text-foreground"
                            title={unverified ? "Проверить и подтвердить" : "Редактировать"}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => setConfirmMetric(m)}
                            className="grid size-11 place-items-center rounded-md sm:size-9 text-muted-foreground transition-colors hover:bg-danger/10 hover:text-red-500"
                            title="Удалить"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete confirm modal */}
      {confirmMetric && (
        <Dialog open onOpenChange={value => { if (!value && !loadingDelete) setConfirmMetric(null) }}>
          <DialogContent>
            <DialogTitle>Удалить запись?</DialogTitle>
            <p className="mb-5 text-sm text-muted-foreground">
              Метрика по каналу «{confirmMetric.channel}» за {formatDate(confirmMetric.date)} будет
              удалена безвозвратно.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmMetric(null)}
                disabled={loadingDelete}
              >
                Отмена
              </Button>
              <Button
                size="sm"
                className="bg-danger text-background hover:bg-danger/90"
                onClick={handleDelete}
                disabled={loadingDelete}
              >
                {loadingDelete && <Loader2 className="size-3.5 animate-spin" />}
                Удалить
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

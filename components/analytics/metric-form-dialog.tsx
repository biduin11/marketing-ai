"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Plus, Loader2 } from "lucide-react"
import type { Metric } from "@prisma/client"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createMetric, updateMetric } from "@/lib/actions/metrics"

interface MetricFormDialogProps {
  projectId: string
  channels: string[]
  editingMetric?: Metric | null
  onEditClose?: () => void
}

const today = () => new Date().toISOString().slice(0, 10)

const emptyForm = () => ({
  channel: "",
  date: today(),
  spend: "",
  revenue: "",
  leads: "",
  clicks: "",
  impressions: "",
  visits: "",
  sales: "",
  newCustomers: "",
  grossProfit: "",
})

function initialForm(metric?: Metric | null): ReturnType<typeof emptyForm> {
  if (!metric) return emptyForm()

  return {
    channel: metric.channel,
    date: new Date(metric.date).toISOString().slice(0, 10),
    spend: String(metric.spend),
    revenue: String(metric.revenue),
    leads: String(metric.leads),
    clicks: String(metric.clicks),
    impressions: String(metric.impressions),
    visits: metric.visits == null ? "" : String(metric.visits),
    sales: metric.sales == null ? "" : String(metric.sales),
    newCustomers: metric.newCustomers == null ? "" : String(metric.newCustomers),
    grossProfit: metric.grossProfit == null ? "" : String(metric.grossProfit),
  }
}

export function MetricFormDialog({
  projectId,
  channels,
  editingMetric,
  onEditClose,
}: MetricFormDialogProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState(() => initialForm(editingMetric))

  const isEditing = !!editingMetric
  const isOpen = open || isEditing

  function set(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function handleClose() {
    if (isEditing) {
      onEditClose?.()
    } else {
      setOpen(false)
      setForm(emptyForm())
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      if (isEditing) {
        const result = await updateMetric(editingMetric!.id, {
          channel: form.channel,
          date: form.date,
          spend: parseFloat(form.spend) || 0,
          revenue: parseFloat(form.revenue) || 0,
          leads: parseInt(form.leads) || 0,
          clicks: parseInt(form.clicks) || 0,
          impressions: parseInt(form.impressions) || 0,
          visits: form.visits.trim() === "" ? null : Number(form.visits),
          sales: form.sales.trim() === "" ? null : Number(form.sales),
          newCustomers: form.newCustomers.trim() === "" ? null : Number(form.newCustomers),
          grossProfit: form.grossProfit.trim() === "" ? null : Number(form.grossProfit),
        })
        if (!result.success) { toast.error(result.error); return }
        toast.success("Метрика обновлена")
        onEditClose?.()
      } else {
        const result = await createMetric({
          projectId,
          channel: form.channel,
          date: form.date,
          spend: parseFloat(form.spend) || 0,
          revenue: parseFloat(form.revenue) || 0,
          leads: parseInt(form.leads) || 0,
          clicks: parseInt(form.clicks) || 0,
          impressions: parseInt(form.impressions) || 0,
          visits: form.visits.trim() === "" ? null : Number(form.visits),
          sales: form.sales.trim() === "" ? null : Number(form.sales),
          newCustomers: form.newCustomers.trim() === "" ? null : Number(form.newCustomers),
          grossProfit: form.grossProfit.trim() === "" ? null : Number(form.grossProfit),
        })
        if (!result.success) { toast.error(result.error); return }
        toast.success("Метрика сохранена")
        setOpen(false)
        setForm(emptyForm())
      }
      router.refresh()
    } catch {
      toast.error("Не удалось сохранить")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={value => {
      if (!loading) {
        if (value) setOpen(true)
        else handleClose()
      }
    }}>
      <DialogTrigger render={<Button size="sm" />}>
        <Plus className="size-3.5" />
        Добавить данные
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle className="pr-10">
          {isEditing ? "Редактировать метрику" : "Добавить метрики"}
        </DialogTitle>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="mfd-channel" className="mb-1 block text-xs">Канал</Label>
              <Input
                id="mfd-channel"
                list="mfd-channels-list"
                placeholder="Instagram"
                value={form.channel}
                onChange={(e) => set("channel", e.target.value)}
                required
              />
              <datalist id="mfd-channels-list">
                {channels.map((c) => <option key={c} value={c} />)}
              </datalist>
            </div>
            <div>
              <Label htmlFor="mfd-date" className="mb-1 block text-xs">Дата</Label>
              <Input
                id="mfd-date"
                type="date"
                value={form.date}
                onChange={(e) => set("date", e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="mfd-spend" className="mb-1 block text-xs">Расходы (₽)</Label>
              <Input id="mfd-spend" type="number" min="0" step="0.01" placeholder="0" value={form.spend} onChange={(e) => set("spend", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="mfd-revenue" className="mb-1 block text-xs">Выручка (₽)</Label>
              <Input id="mfd-revenue" type="number" min="0" step="0.01" placeholder="0" value={form.revenue} onChange={(e) => set("revenue", e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="mfd-leads" className="mb-1 block text-xs">Лиды</Label>
              <Input id="mfd-leads" type="number" min="0" placeholder="0" value={form.leads} onChange={(e) => set("leads", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="mfd-clicks" className="mb-1 block text-xs">Клики</Label>
              <Input id="mfd-clicks" type="number" min="0" placeholder="0" value={form.clicks} onChange={(e) => set("clicks", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="mfd-impressions" className="mb-1 block text-xs">Показы</Label>
              <Input id="mfd-impressions" type="number" min="0" placeholder="0" value={form.impressions} onChange={(e) => set("impressions", e.target.value)} />
            </div>
          </div>

          <p className="text-xs text-muted-foreground">Необязательные фактические данные. Пустое поле — нет данных, 0 — подтверждённое нулевое значение. Валовая прибыль: выручка минус себестоимость, до расходов на рекламу.</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="mfd-visits" className="mb-1 block text-xs">Визиты</Label>
              <Input id="mfd-visits" type="number" min="0" max="2147483647" step="1" placeholder="Нет данных" value={form.visits} onChange={(e) => set("visits", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="mfd-sales" className="mb-1 block text-xs">Продажи</Label>
              <Input id="mfd-sales" type="number" min="0" max="2147483647" step="1" placeholder="Нет данных" value={form.sales} onChange={(e) => set("sales", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="mfd-newCustomers" className="mb-1 block text-xs">Новые клиенты</Label>
              <Input id="mfd-newCustomers" type="number" min="0" max="2147483647" step="1" placeholder="Нет данных" value={form.newCustomers} onChange={(e) => set("newCustomers", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="mfd-grossProfit" className="mb-1 block text-xs">Валовая прибыль до рекламы (₽)</Label>
              <Input id="mfd-grossProfit" type="number" step="0.01" placeholder="Нет данных" value={form.grossProfit} onChange={(e) => set("grossProfit", e.target.value)} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={loading}>
              Отмена
            </Button>
            <Button type="submit" size="sm" disabled={loading || !form.channel.trim()}>
              {loading && <Loader2 className="size-3.5 animate-spin" />}
              {isEditing ? "Сохранить изменения" : "Сохранить"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

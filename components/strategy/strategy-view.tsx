"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  RefreshCw,
  Loader2,
  CalendarDays,
  FileText,
  Target,
  ListChecks,
  Milestone,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/empty-state"
import { KpiCard } from "@/components/strategy/kpi-card"
import { TaskList, type TaskItem } from "@/components/strategy/task-list"
import { StatCard, StatRow } from "@/components/shared/stat-card"
import { ExportPdfButton } from "@/components/shared/export-pdf-button"
import { runStrategy } from "@/lib/actions/ai"
import type { Strategy, Horizon } from "@/lib/ai/schemas/strategy"
import { cn } from "@/lib/utils"
import { ArtifactVersionSelect } from "@/components/shared/artifact-version-select"

export interface StrategyEntry {
  artifactId: string
  version: number
  createdAt?: string
  data: Strategy
  doneKeys: string[]
}

interface StrategyViewProps {
  projectId: string
  entries: Record<number, StrategyEntry | null>
  allVersionEntries?: Record<number, StrategyEntry[]>
}

const horizons: { value: Horizon; label: string }[] = [
  { value: 30, label: "30 дней" },
  { value: 90, label: "90 дней" },
  { value: 180, label: "180 дней" },
  { value: 365, label: "1 год" },
]

export function StrategyView({ projectId, entries, allVersionEntries }: StrategyViewProps) {
  const router = useRouter()
  const [horizon, setHorizon] = useState<Horizon>(30)
  const [loading, setLoading] = useState(false)
  const [selectedVersionId, setSelectedVersionId] = useState<Record<number, string>>({})

  const versions = allVersionEntries?.[horizon] ?? []
  const activeVersionId = selectedVersionId[horizon] ?? versions[0]?.artifactId ?? ""
  const entry = versions.find((v) => v.artifactId === activeVersionId) ?? entries[horizon] ?? null

  function handleVersionChange(id: string) {
    setSelectedVersionId((prev) => ({ ...prev, [horizon]: id }))
  }

  async function generate(force: boolean) {
    setLoading(true)
    try {
      const result = await runStrategy(projectId, horizon, force)
      if (!result.success) {
        toast.error(result.error)
        return
      }
      toast.success(force ? "Стратегия обновлена" : "Стратегия готова")
      router.refresh()
    } catch {
      toast.error("Не удалось сгенерировать стратегию")
    } finally {
      setLoading(false)
    }
  }

  const tasks: TaskItem[] = entry
    ? entry.data.roadmap.map((r, i) => ({
        taskKey: `roadmap-${i}`,
        task: r.task,
        dueDate: r.dueDate,
        done: entry.doneKeys.includes(`roadmap-${i}`),
      }))
    : []

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-h2 text-foreground">Стратегия</h1>
          <p className="text-sm text-muted-foreground">
            Выберите срок маркетингового плана
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {versions.length > 1 && (
            <ArtifactVersionSelect
              versions={versions.map((v) => ({
                id: v.artifactId,
                version: v.version,
                createdAt: v.createdAt ?? new Date().toISOString(),
              }))}
              selectedId={activeVersionId}
              onSelect={handleVersionChange}
            />
          )}
          {entry && (
            <ExportPdfButton
              printAreaId="strategy-print-area"
              filename={`strategy-${horizon}d`}
            />
          )}
          {entry ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => generate(true)}
              disabled={loading}
            >
              {loading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RefreshCw className="size-3.5" />
              )}
              Обновить
            </Button>
          ) : (
            <Button size="sm" onClick={() => generate(false)} disabled={loading}>
              {loading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <ListChecks className="size-3.5" />
              )}
              Составить план
            </Button>
          )}
        </div>
      </div>

      {/* Horizon switcher */}
      <div className="grid grid-cols-2 rounded-lg border bg-card p-1 sm:inline-flex">
        {horizons.map((h) => (
          <button
            key={h.value}
            aria-pressed={horizon === h.value}
            onClick={() => setHorizon(h.value)}
            className={cn(
              "min-h-11 rounded-md px-3 py-1.5 sm:min-h-9 text-sm font-medium transition-colors",
              horizon === h.value
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {h.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {!entry ? (
        <div className="flex items-center justify-center">
          <EmptyState
            icon={CalendarDays}
            title={`План на ${horizons.find((h) => h.value === horizon)?.label} не создан`}
            description="В плане будут цели, показатели и задачи по неделям."
          />
        </div>
      ) : (
        <div id="strategy-print-area" className="space-y-6">
          {/* Метрик-строка — фирменный приём эталона (#1) */}
          <StatRow cols={4}>
            <StatCard
              label="Горизонт"
              value={horizons.find((h) => h.value === horizon)?.label ?? `${horizon} дн.`}
              sub="планирования"
              icon={CalendarDays}
            />
            <StatCard
              label="KPI"
              value={entry.data.kpi.length}
              sub="целевых метрик"
              icon={Target}
            />
            <StatCard
              label="Недель / этапов"
              value={entry.data.weeks.length}
              sub="в дорожной карте"
              icon={Milestone}
            />
            <StatCard
              label="Задач"
              value={tasks.length}
              sub="к выполнению"
              icon={ListChecks}
            />
          </StatRow>

          {/* Summary — с иконкой-в-чипе (#3) */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-muted">
                <FileText className="size-4 text-muted-foreground" />
              </span>
              <h2 className="text-sm font-semibold text-foreground">Резюме стратегии</h2>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {entry.data.summary}
            </p>
          </div>

          {/* KPI */}
          <div>
            <h2 className="mb-3 text-sm font-medium text-foreground">KPI</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {entry.data.kpi.map((k, i) => (
                <KpiCard key={i} name={k.name} target={k.target} />
              ))}
            </div>
          </div>

          {/* Weeks + Tasks */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-muted">
                  <Milestone className="size-4 text-muted-foreground" />
                </span>
                <h2 className="text-sm font-semibold text-foreground">
                  Этапы работы
                </h2>
              </div>
              {/* Timeline с вертикальной линией и нумерованными узлами (#7) */}
              <ol className="relative pl-6 before:absolute before:left-2 before:inset-y-1 before:w-px before:bg-border">
                {entry.data.weeks.map((w) => (
                  <li key={w.n} className="relative pb-5 last:pb-0">
                    <span className="absolute -left-6 flex size-4 items-center justify-center rounded-full border-2 border-card bg-foreground text-[9px] font-bold text-background">
                      {w.n}
                    </span>
                    <p className="text-sm font-medium text-foreground">
                      {w.title}
                    </p>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                      {w.focus}
                    </p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-muted">
                  <ListChecks className="size-4 text-muted-foreground" />
                </span>
                <h2 className="text-sm font-semibold text-foreground">
                  Задачи
                </h2>
              </div>
              <TaskList key={entry.artifactId} artifactId={entry.artifactId} tasks={tasks} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

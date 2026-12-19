"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  FileChartColumn,
  RefreshCw,
  Loader2,
  FileText,
  Download,
  Trophy,
  ShieldAlert,
  Lightbulb,
  Flag,
  CheckCircle2,
  AlertTriangle,
  type LucideIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/empty-state"
import { StatCard, StatRow } from "@/components/shared/stat-card"
import { runReport } from "@/lib/actions/ai"
import type { ExecutiveReport } from "@/lib/ai/schemas/executiveReport"
import { cn } from "@/lib/utils"

const PDF_FONT = "NotoSans"
const PDF_FONT_REGULAR = "NotoSans-Regular.ttf"
const PDF_FONT_BOLD = "NotoSans-Bold.ttf"

async function loadPdfFont(fileName: string): Promise<string> {
  const response = await fetch(`/fonts/noto-sans/${fileName}`)
  if (!response.ok) throw new Error(`Could not load PDF font ${fileName}`)
  const blob = await response.blob()

  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const data = reader.result
      if (typeof data !== "string") {
        reject(new Error(`Could not encode PDF font ${fileName}`))
        return
      }
      resolve(data.slice(data.indexOf(",") + 1))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

type SectionTone = "success" | "danger" | "warning" | "neutral"

const SECTION_TONE: Record<
  SectionTone,
  { chip: string; icon: string; marker: string }
> = {
  success: { chip: "bg-success/10 text-success", icon: "text-success", marker: "bg-success" },
  danger: { chip: "bg-danger/10 text-danger", icon: "text-danger", marker: "bg-danger" },
  warning: { chip: "bg-warning/10 text-warning", icon: "text-warning", marker: "bg-warning" },
  neutral: { chip: "bg-muted text-foreground", icon: "text-foreground", marker: "bg-foreground" },
}

/** Карточка секции с иконкой-в-чипе, заголовком и счётчиком (паттерн эталона #3). */
function SectionCard({
  title,
  icon: Icon,
  tone,
  count,
  children,
}: {
  title: string
  icon: LucideIcon
  tone: SectionTone
  count?: number
  children: React.ReactNode
}) {
  const t = SECTION_TONE[tone]
  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        <span className={cn("flex size-8 items-center justify-center rounded-lg", t.chip)}>
          <Icon className="size-4" />
        </span>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {count != null && (
          <Badge variant="muted" className="ml-auto">
            {count}
          </Badge>
        )}
      </div>
      {children}
    </div>
  )
}

/** Список с семантическими маркерами-точками вместо голых буллетов. */
function MarkerList({ items, tone }: { items: string[]; tone: SectionTone }) {
  const t = SECTION_TONE[tone]
  return (
    <ul className="space-y-2.5">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-2.5 text-sm text-foreground">
          <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", t.marker)} />
          <span className="leading-relaxed">{item}</span>
        </li>
      ))}
    </ul>
  )
}

type ReportTab = "weekly" | "monthly" | "quarterly"
type ArtifactType = "REPORT_WEEKLY" | "REPORT_MONTHLY" | "REPORT_QUARTERLY"

interface ReportEntry {
  report: ExecutiveReport
  id: string
  version: number
}

interface ReportsViewProps {
  projectId: string
  weekly: ReportEntry | null
  monthly: ReportEntry | null
  quarterly: ReportEntry | null
}

const TABS: { id: ReportTab; label: string; artifactType: ArtifactType; defaultDays: number }[] = [
  { id: "weekly", label: "Неделя", artifactType: "REPORT_WEEKLY", defaultDays: 7 },
  { id: "monthly", label: "Месяц", artifactType: "REPORT_MONTHLY", defaultDays: 30 },
  { id: "quarterly", label: "Квартал", artifactType: "REPORT_QUARTERLY", defaultDays: 90 },
]

function getDefaultRange(days: number): { from: string; to: string } {
  const to = new Date()
  const from = new Date()
  from.setDate(from.getDate() - days + 1)
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  }
}

function formatPeriod(from: string, to: string): string {
  const f = new Date(from).toLocaleDateString("ru-RU", { day: "numeric", month: "long" })
  const t = new Date(to).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })
  return `${f} — ${t}`
}

export function ReportsView({ projectId, weekly, monthly, quarterly }: ReportsViewProps) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<ReportTab>("monthly")
  const [loading, setLoading] = useState(false)
  const [pdfLoading, setPdfLoading] = useState(false)

  const defaultRange = getDefaultRange(
    TABS.find((t) => t.id === activeTab)!.defaultDays
  )
  const [from, setFrom] = useState(defaultRange.from)
  const [to, setTo] = useState(defaultRange.to)

  function handleTabChange(tab: ReportTab) {
    setActiveTab(tab)
    const { defaultDays } = TABS.find((t) => t.id === tab)!
    const range = getDefaultRange(defaultDays)
    setFrom(range.from)
    setTo(range.to)
  }

  const currentEntry = { weekly, monthly, quarterly }[activeTab]
  const artifactType = TABS.find((t) => t.id === activeTab)!.artifactType

  async function generate(force: boolean) {
    if (from > to) {
      toast.error("Дата начала не может быть позже даты окончания")
      return
    }
    setLoading(true)
    try {
      const result = await runReport(projectId, {
        type: artifactType,
        from,
        to,
        period: formatPeriod(from, to),
      }, force)
      if (!result.success) {
        toast.error(result.error)
        return
      }
      toast.success(force ? "Отчёт обновлён" : "Отчёт готов")
      router.refresh()
    } catch {
      toast.error("Не удалось сгенерировать отчёт")
    } finally {
      setLoading(false)
    }
  }

  async function downloadPdf() {
    if (!currentEntry) return
    setPdfLoading(true)
    try {
      const [{ jsPDF }, regularFont, boldFont] = await Promise.all([
        import("jspdf"),
        loadPdfFont(PDF_FONT_REGULAR),
        loadPdfFont(PDF_FONT_BOLD),
      ])
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", putOnlyUsedFonts: true })
      doc.addFileToVFS(PDF_FONT_REGULAR, regularFont)
      doc.addFileToVFS(PDF_FONT_BOLD, boldFont)
      doc.addFont(PDF_FONT_REGULAR, PDF_FONT, "normal")
      doc.addFont(PDF_FONT_BOLD, PDF_FONT, "bold")
      const report = currentEntry.report
      const period = formatPeriod(from, to)

      let y = 20
      const margin = 20
      const width = 170

      doc.setFont(PDF_FONT, "bold")
      doc.setFontSize(18)
      doc.text("Executive Report", margin, y)
      y += 8

      doc.setFont(PDF_FONT, "normal")
      doc.setFontSize(10)
      doc.setTextColor(107, 114, 128)
      doc.text(period, margin, y)
      y += 12

      doc.setFont(PDF_FONT, "bold")
      doc.setFontSize(14)
      doc.setTextColor(17, 17, 17)
      const headlineLines = doc.splitTextToSize(report.headline, width) as string[]
      doc.text(headlineLines, margin, y)
      y += headlineLines.length * 7 + 6

      doc.setFont(PDF_FONT, "normal")
      doc.setFontSize(10)
      doc.setTextColor(55, 65, 81)
      const summaryLines = doc.splitTextToSize(report.summary, width) as string[]
      doc.text(summaryLines, margin, y)
      y += summaryLines.length * 5 + 10

      function addSection(title: string, items: string[]) {
        const pageBottom = 270
        const lineHeight = 5
        const headingGap = 6
        const linesBelowHeading = Math.floor((pageBottom - margin - headingGap) / lineHeight)
        function nextPage() {
          doc.addPage()
          y = margin
        }

        doc.setFont(PDF_FONT, "normal")
        doc.setFontSize(10)
        const wrappedItems = items.map((item) => doc.splitTextToSize(`• ${item}`, width) as string[])
        const firstItemLines = Math.min(wrappedItems[0]?.length ?? 0, linesBelowHeading)
        if (y + headingGap + firstItemLines * lineHeight > pageBottom) nextPage()

        doc.setFont(PDF_FONT, "bold")
        doc.setFontSize(11)
        doc.setTextColor(17, 17, 17)
        doc.text(title, margin, y)
        y += headingGap
        doc.setFont(PDF_FONT, "normal")
        doc.setFontSize(10)
        doc.setTextColor(55, 65, 81)
        for (const [index, lines] of wrappedItems.entries()) {
          if (index > 0 && y + lines.length * lineHeight > pageBottom) nextPage()

          let start = 0
          while (start < lines.length) {
            if (y + lineHeight > pageBottom) nextPage()
            const availableLines = Math.floor((pageBottom - y) / lineHeight)
            const pageLines = lines.slice(start, start + availableLines)
            doc.text(pageLines, margin, y)
            y += pageLines.length * lineHeight
            start += pageLines.length
          }
          y += 2
        }
        y += 4
      }

      addSection("Достижения", report.wins)
      addSection("Риски", report.risks)
      addSection("Рекомендации", report.recommendations)
      addSection("Фокус следующего периода", report.nextPeriodFocus)

      doc.setFontSize(8)
      doc.setTextColor(156, 163, 175)
      doc.text(`AI Marketing OS · ${new Date().toLocaleDateString("ru-RU")}`, margin, 287)

      doc.save(`report-${activeTab}-${from}.pdf`)
      toast.success("PDF скачан")
    } catch {
      toast.error("Не удалось создать PDF")
    } finally {
      setPdfLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-h2 text-foreground">Отчёты</h1>
          <p className="text-sm text-muted-foreground">
            Итоги работы и рекомендации для руководителя
          </p>
        </div>
        {currentEntry && (
          <Button
            variant="outline"
            size="sm"
            onClick={downloadPdf}
            disabled={pdfLoading}
          >
            {pdfLoading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            Скачать PDF
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-col gap-1 rounded-xl bg-muted p-1 sm:flex-row">
        {TABS.map((t) => (
          <button
            key={t.id}
            aria-pressed={activeTab === t.id}
            onClick={() => handleTabChange(t.id)}
            className={
              activeTab === t.id
                ? "min-h-11 flex-1 rounded-lg sm:min-h-9 bg-card px-3 py-1.5 text-sm font-medium text-foreground shadow-sm"
                : "min-h-11 flex-1 rounded-lg sm:min-h-9 px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Period picker */}
      <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-end">
        <div>
          <Label htmlFor="report-from" className="mb-1 block text-xs text-muted-foreground">Начало периода</Label>
          <Input
            id="report-from" type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full sm:w-40"
          />
        </div>
        <div>
          <Label htmlFor="report-to" className="mb-1 block text-xs text-muted-foreground">Конец периода</Label>
          <Input
            id="report-to" type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-full sm:w-40"
          />
        </div>
        {currentEntry ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => generate(true)}
            disabled={loading}
          >
            {loading ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
            Обновить отчёт
          </Button>
        ) : (
          <Button size="sm" onClick={() => generate(false)} disabled={loading}>
            {loading ? <Loader2 className="size-3.5 animate-spin" /> : <FileChartColumn className="size-3.5" />}
            Создать отчёт
          </Button>
        )}
      </div>

      {/* Report display */}
      {!currentEntry ? (
        <div className="flex items-center justify-center">
          <EmptyState
            icon={FileText}
            title="Отчёт не создан"
            description="Укажите даты. Готовый отчёт можно скачать в PDF."
          />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Headline — акцентный вывод с иконкой-в-чипе */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-foreground text-background">
                <FileChartColumn className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Главный вывод
                  </p>
                  <Badge variant="outline" size="sm">
                    версия {currentEntry.version}
                  </Badge>
                </div>
                <p className="font-heading text-h3 leading-snug text-foreground">
                  {currentEntry.report.headline}
                </p>
              </div>
            </div>
          </div>

          {/* Метрик-строка — фирменный приём эталона (#1) */}
          <StatRow cols={4}>
            <StatCard
              label="Достижения"
              value={currentEntry.report.wins.length}
              sub="за период"
              icon={Trophy}
              tone="success"
            />
            <StatCard
              label="Риски"
              value={currentEntry.report.risks.length}
              sub="требуют внимания"
              icon={ShieldAlert}
              tone="danger"
            />
            <StatCard
              label="Рекомендации"
              value={currentEntry.report.recommendations.length}
              sub="к внедрению"
              icon={Lightbulb}
            />
            <StatCard
              label="Фокусы"
              value={currentEntry.report.nextPeriodFocus.length}
              sub="след. период"
              icon={Flag}
              tone="warning"
            />
          </StatRow>

          {/* Summary */}
          <SectionCard title="Исполнительное резюме" icon={FileText} tone="neutral">
            <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {currentEntry.report.summary}
            </p>
          </SectionCard>

          {/* Wins / Risks */}
          <div className="grid gap-5 sm:grid-cols-2">
            <SectionCard
              title="Достижения"
              icon={CheckCircle2}
              tone="success"
              count={currentEntry.report.wins.length}
            >
              <MarkerList items={currentEntry.report.wins} tone="success" />
            </SectionCard>
            <SectionCard
              title="Риски"
              icon={AlertTriangle}
              tone="danger"
              count={currentEntry.report.risks.length}
            >
              <MarkerList items={currentEntry.report.risks} tone="danger" />
            </SectionCard>
          </div>

          {/* Recommendations — нумерованные кружки (#4) */}
          <SectionCard
            title="Рекомендации"
            icon={Lightbulb}
            tone="neutral"
            count={currentEntry.report.recommendations.length}
          >
            <ol className="space-y-3">
              {currentEntry.report.recommendations.map((rec, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-[11px] font-semibold text-background">
                    {i + 1}
                  </span>
                  <p className="text-sm leading-relaxed text-foreground">{rec}</p>
                </li>
              ))}
            </ol>
          </SectionCard>

          {/* Next period focus — мини-карточки с флагом вместо буллетов */}
          <SectionCard
            title="Фокус следующего периода"
            icon={Flag}
            tone="warning"
            count={currentEntry.report.nextPeriodFocus.length}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              {currentEntry.report.nextPeriodFocus.map((item, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 p-3"
                >
                  <Flag className="mt-0.5 size-3.5 shrink-0 text-warning" />
                  <p className="text-sm leading-snug text-foreground">{item}</p>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  )
}

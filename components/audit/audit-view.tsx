"use client"

import { useEffect, useRef, useState } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { runExpressAudit, type AuditItem } from "@/lib/actions/audit"
import { AUDIT_QUESTIONS, categoryLabel } from "@/lib/audit-questions"
import { cn } from "@/lib/utils"

interface AuditViewProps {
  projectId: string
  initialAudits: AuditItem[]
}

const IMPACT_LABEL = { высокий: "высокое", средний: "среднее", низкий: "низкое" }

const DATE_FORMAT = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit", month: "2-digit", year: "numeric",
  hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow",
})

function AuditResult({ audit }: { audit: AuditItem }) {
  const categories = Object.entries(audit.categoryScores)

  return (
    <div className="space-y-5">
      <section className="rounded-xl border bg-card p-4 sm:p-6">
        <div className="grid items-center gap-3 sm:grid-cols-[auto_1fr] sm:gap-6">
          <p className="flex items-baseline gap-2 text-sm text-muted-foreground" aria-live="polite">
            <span className="text-4xl font-semibold tracking-tight text-foreground tabular-nums">{audit.score}</span> из 100
          </p>
          <div>
            <h2 className="mb-1 text-lg font-semibold">{audit.level}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{audit.summary}</p>
          </div>
        </div>

        {categories.length > 0 && (
          <div className="mt-5 border-t pt-5">
            <h2 className="mb-4 text-base font-semibold">Оценки по направлениям</h2>
            <dl className="space-y-3">
              {categories.map(([key, score]) => (
                <div key={key} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[12rem_1fr]">
                  <dt className="text-sm">{categoryLabel(key)}</dt>
                  <dd className="contents sm:flex sm:items-center sm:gap-4">
                    <div aria-hidden="true" className="col-span-2 row-start-2 h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-foreground" style={{ width: `${score}%` }} />
                    </div>
                    <span className="text-right text-sm font-medium tabular-nums sm:w-12">{score}%</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </section>

      {audit.growthPoints.length > 0 && (
        <section className="rounded-xl border bg-card p-4 sm:p-6">
          <h2 className="text-base font-semibold">Что улучшить в первую очередь</h2>
          <ol className="divide-y">
            {audit.growthPoints.map((point, i) => (
              <li key={i} className="py-4 last:pb-0">
                <h3 className="text-sm font-semibold">{i + 1}. {point.title}</h3>
                <p className="mt-1 text-xs text-muted-foreground">Влияние на бизнес — {IMPACT_LABEL[point.impact]}</p>
                <p className="mt-2 text-sm leading-relaxed">{point.description}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {audit.quickWins.length > 0 && (
        <section className="rounded-xl border bg-card p-4 sm:p-6">
          <h2 className="text-base font-semibold">План на ближайшие две недели</h2>
          <ul className="divide-y">
            {audit.quickWins.map((action, i) => (
              <li key={i} className="py-4 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-1">
                  <h3 className="text-sm font-semibold">{action.title}</h3>
                  <span className="text-xs text-muted-foreground">{action.timeframe}</span>
                </div>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{action.description}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="rounded-xl border bg-card px-4 sm:px-6">
        <summary className="cursor-pointer py-4 text-sm font-semibold">Ответы на вопросы</summary>
        <dl className="divide-y">
          {AUDIT_QUESTIONS.map((question) => (
            <div className="py-3 text-sm" key={question.id}>
              <dt className="text-muted-foreground">{question.question}</dt>
              <dd className="mt-1 font-medium">{question.options.find(opt => opt.value === audit.answers[question.id])?.label ?? "Нет ответа"}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  )
}

export function AuditView({ projectId, initialAudits }: AuditViewProps) {
  const [audits, setAudits] = useState(initialAudits)
  const [activeId, setActiveId] = useState(initialAudits[0]?.id)
  const [showForm, setShowForm] = useState(!initialAudits.length)
  const [currentQ, setCurrentQ] = useState(0)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const heading = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)
  const activeAudit = audits.find(a => a.id === activeId)

  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: "start" })
  }, [showForm, currentQ])

  function navigate(index: number) {
    moved.current = true
    setError("")
    setCurrentQ(index)
  }

  async function handleSubmit() {
    if (loading) return
    setLoading(true)
    setError("")
    try {
      const result = await runExpressAudit(projectId, answers)
      if (!result.success) {
        setError(result.error)
        return
      }
      setAudits(prev => [result.data, ...prev])
      setActiveId(result.data.id)
      setAnswers({})
      navigate(0)
      setShowForm(false)
    } catch {
      setError("Не удалось получить результат. Проверьте соединение и повторите попытку.")
    } finally {
      setLoading(false)
    }
  }

  const count = Object.keys(answers).length
  if (!showForm && activeAudit) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 ref={heading} tabIndex={-1} className="scroll-mt-6 font-heading text-h2">Результат аудита</h1>
          <Button variant="outline" onClick={() => { moved.current = true; setShowForm(true) }}>
            {count ? "Продолжить аудит" : "Пройти заново"}
          </Button>
        </div>
        {audits.length > 1 ? (
          <label className="flex flex-wrap items-center gap-2 text-sm">
            История аудитов (МСК)
            <select className="min-h-11 w-full rounded-md border bg-card px-2 text-sm sm:w-auto" value={activeId} onChange={event => setActiveId(event.target.value)}>
              {audits.map(a => (
                <option key={a.id} value={a.id}>{DATE_FORMAT.format(new Date(a.createdAt))} · {a.score}/100</option>
              ))}
            </select>
          </label>
        ) : (
          <p className="text-sm text-muted-foreground">{DATE_FORMAT.format(new Date(activeAudit.createdAt))} МСК</p>
        )}
        <AuditResult key={activeAudit.id} audit={activeAudit} />
      </div>
    )
  }

  const question = AUDIT_QUESTIONS[currentQ]!
  const total = AUDIT_QUESTIONS.length
  const isLast = currentQ === total - 1
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-heading text-h2">Экспресс-аудит маркетинга</h1>
        {activeAudit && (
          <Button variant="outline" disabled={loading} onClick={() => { moved.current = true; setShowForm(false) }}>
            К результату
          </Button>
        )}
      </div>
      <div className="rounded-xl border bg-card p-4 sm:p-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-1 text-sm text-muted-foreground">
          <span>Вопрос {currentQ + 1} из {total}</span>
          <span>{question.category}</span>
        </div>
        <div role="progressbar" aria-label="Дано ответов" aria-valuenow={count} aria-valuemin={0} aria-valuemax={total} className="mb-5 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-brand" style={{ width: `${100 * count / total}%` }} />
        </div>
        <h2 ref={heading} tabIndex={-1} id="audit-question" className="mb-4 scroll-mt-24 text-lg font-semibold leading-snug sm:text-xl">
          <span className="sr-only">Вопрос {currentQ + 1} из {total}. </span>
          {question.question}
        </h2>
        <div role="radiogroup" aria-labelledby="audit-question" className="space-y-2" key={question.id}>
          {question.options.map(opt => {
            const selected = answers[question.id] === opt.value
            return (
              <label key={opt.value} className={cn(
                "flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-3 text-sm sm:px-4",
                selected ? "border-foreground bg-muted font-medium" : "border-border hover:border-muted-foreground",
                loading && "cursor-wait"
              )}>
                <input type="radio" name={question.id} className="size-4 shrink-0 accent-foreground"
                  checked={selected} disabled={loading} value={opt.value}
                  onChange={() => { setAnswers(prev => ({ ...prev, [question.id]: opt.value })); setError("") }} />
                {opt.label}
              </label>
            )
          })}
        </div>
        {isLast && <p className="mt-4 text-sm text-muted-foreground">ИИ подготовит оценку и рекомендации по вашим ответам. Результат сохранится в проекте.</p>}
        {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {currentQ > 0 && (
            <Button className="px-3" variant="outline" disabled={loading} onClick={() => navigate(currentQ - 1)}>Назад</Button>
          )}
          {isLast ? (
            <Button className="ml-auto px-3" onClick={handleSubmit} disabled={count < total || loading}>
              {loading ? <><Loader2 className="size-4 animate-spin" />Подготовка…</> : "Получить результат"}
            </Button>
          ) : (
            <Button className="ml-auto px-6" disabled={answers[question.id] === undefined} onClick={() => navigate(currentQ + 1)}>Далее</Button>
          )}
        </div>
      </div>
    </div>
  )
}

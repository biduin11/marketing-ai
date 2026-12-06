"use client"

import { useEffect, useState, useTransition, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Loader2, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { applyResearchProfile, runBusinessResearch, saveResearchField, saveResearchInputs } from "@/lib/actions/business-research"
import { useProjectStore } from "@/lib/store/project-store"
import { inputSchema, publicLink, type Field, type FieldKey, type Profile, type Question, type ResearchInput, type Source } from "@/lib/business-research/profile"
import { numericFields, sections } from "./fields"

const statuses: Record<string, string> = {
  plan: "Черновик подготовлен по вашим вводным.",
  unavailable: "Поиск недоступен. Черновик подготовлен по вашим вводным.",
  no_match: "Не удалось уверенно найти компанию. Проверьте черновик или уточните ссылку.",
  partial: "Часть поисковых запросов недоступна. Проверьте сведения и источники.",
  complete: "Исследование завершено. Проверьте и подтвердите сведения.",
  skipped: "Черновик подготовлен без веб-поиска.",
  generating: "Формируем черновик анкеты.",
  generation_failed: "Ответ ИИ не прошёл проверку или сервис недоступен. Вводные сохранены.",
}
const labels = { FACT: "Факт", HYPOTHESIS: "Гипотеза", RECOMMENDATION: "Рекомендация", UNKNOWN: "Неизвестно" }
const itemLabels = {
  name: "Название", margin: "Маржа, %", salesShare: "Доля продаж, %", stage: "Стадия", description: "Описание",
  site: "Сайт", vk: "ВКонтакте", telegram: "Telegram", instagram: "Instagram", youtube: "YouTube",
  tiktok: "TikTok", yandexMaps: "Яндекс Карты", twogis: "2ГИС",
}
const productColumns = ["name", "margin", "salesShare", "stage"] as const
const competitorColumns = ["name", "description", "site", "vk", "telegram", "instagram", "youtube", "tiktok", "yandexMaps", "twogis"] as const

type Props = {
  projectId: string | null
  draftId: string | null
  projectVersion: string | null
  baseVersion: string | null
  revision: number
  status: string | null
  hasInputs: boolean
  running: boolean
  initial: ResearchInput
  sources: Source[]
  candidates: { url: string; title: string; excerpt: string }[]
  fields: Profile
  questions: Question[]
}

function fieldText(value: unknown): string {
  if (Array.isArray(value)) return value.map((item) => typeof item === "object" && item !== null
    ? Object.entries(item).filter(([, detail]) => detail !== null).map(([key, detail]) =>
        `${itemLabels[key as keyof typeof itemLabels] ?? key}: ${detail}`).join(" · ")
    : String(item)).join("\n")
  return value == null ? "" : String(value)
}

function parseText(key: FieldKey, value: string) {
  if (numericFields.has(key)) return value.trim() ? Number(value) : null
  if (key === "products" || key === "regions") return value.split(/[\n,]/).map((part) => part.trim()).filter(Boolean)
  return value.trim()
}

function FieldEditor({ name, field, title, disabled, save, confirm, unknown, sources }: {
  name: FieldKey
  field: Field
  title: string
  disabled: boolean
  save: (value: unknown) => void
  confirm: () => void
  unknown: () => void
  sources: Source[]
}) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(fieldText(field.value))
  const [rows, setRows] = useState<Record<string, string>[]>(() =>
    Array.isArray(field.value) ? field.value.filter((row) => row && typeof row === "object")
      .map((row) => Object.fromEntries(Object.entries(row).map(([key, entry]) => [key, String(entry ?? "")]))) : [])
  const columns = name === "productsDetailed" ? productColumns : name === "competitorsDetailed" ? competitorColumns : null
  const summary = fieldText(field.value)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!columns) save(parseText(name, value))
    else save(rows.map((row) => Object.fromEntries(columns.map((key) => {
      const current = row[key]?.trim()
      return [key, !current ? null : key === "margin" || key === "salesShare" ? Number(current) : current]
    }))))
  }
  return <article className="min-w-0 space-y-2 rounded-lg border p-3">
    <h3 className="text-sm font-medium">{title}</h3>
    <p className="text-xs text-muted-foreground">
      {labels[field.status]}{field.value !== null && ` · ${Math.round(field.confidence * 100)}%`}
      {field.confirmation === "confirmed" && " · Подтверждено"}
      {field.confirmation === "unknown" && " · Отмечено как неизвестное"}
      {field.value !== null && ` · ${new Date(field.updatedAt).toLocaleDateString("ru-RU")}`}
    </p>
    {editing ? <form onSubmit={submit} className="space-y-2">
      {columns ? <>
        {rows.map((row, index) => <fieldset key={index} className="grid gap-2 rounded border p-2 sm:grid-cols-2">
          {columns.map((key) => <label key={key} className="space-y-1 text-xs">
            {itemLabels[key]}
            <Input required={key === "name"} value={row[key] ?? ""} onChange={(e) => {
              const next = e.target.value
              setRows((current) => current.map((item, i) => i === index ? { ...item, [key]: next } : item))
            }} />
          </label>)}
          <Button type="button" variant="ghost" size="sm" onClick={() => setRows((current) => current.filter((_, i) => i !== index))}>Удалить</Button>
        </fieldset>)}
        <Button type="button" variant="outline" size="sm" disabled={rows.length >= (name === "productsDetailed" ? 12 : 10)}
          onClick={() => setRows((current) => [...current, {}])}>Добавить карточку</Button>
      </> : <Textarea aria-label={title} value={value} onChange={(e) => setValue(e.target.value)}
        inputMode={numericFields.has(name) ? "numeric" : undefined} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={disabled}>Сохранить ответ</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Отмена</Button>
      </div>
    </form> : <>
      <p className="whitespace-pre-line break-words text-sm">{summary || "Нет данных"}</p>
      {field.sourceIds.includes("user") && <p className="text-xs text-muted-foreground">Ваши данные</p>}
      {field.sourceIds.includes("project") && <p className="text-xs text-muted-foreground">Текущая анкета</p>}
      {sources.filter((source) => field.sourceIds.includes(source.id)).map((source) =>
        <a key={source.id} href={publicLink(source.url) ?? undefined} target="_blank" rel="noopener noreferrer"
          className="block break-words text-xs underline">{source.title || source.url}</a>)}
      <div className="flex flex-wrap gap-1">
        {field.confirmation === "pending" && field.value !== null &&
          <Button size="sm" variant="outline" disabled={disabled} onClick={confirm}>Подтвердить</Button>}
        <Button size="sm" variant="ghost" disabled={disabled} onClick={() => setEditing(true)}>Изменить</Button>
        {name !== "name" && field.confirmation !== "unknown" &&
          <Button size="sm" variant="ghost" disabled={disabled} onClick={unknown}>Не знаю</Button>}
      </div>
    </>}
  </article>
}

export function BusinessResearch(props: Props) {
  const router = useRouter()
  const setActiveProjectId = useProjectStore((state) => state.setActiveProjectId)
  const [input, setInput] = useState(props.initial)
  const [links, setLinks] = useState(props.initial.links.join("\n"))
  const [operation, setOperation] = useState<"search" | "save" | null>(null)
  const [message, setMessage] = useState("")
  const [acceptUpdate, setAcceptUpdate] = useState(false)
  const [pending, startTransition] = useTransition()
  const busy = pending || props.running
  const conflict = props.baseVersion !== null && props.baseVersion !== props.projectVersion
  const draftId = props.draftId
  const unsavedInputs = input.name !== props.initial.name || input.region !== props.initial.region ||
    input.activity !== props.initial.activity || input.goal !== props.initial.goal ||
    input.website !== props.initial.website || JSON.stringify(links.split(/\s+/).filter(Boolean)) !== JSON.stringify(props.initial.links)

  useEffect(() => {
    if (!props.running) return
    const poll = window.setInterval(() => router.refresh(), 2500)
    return () => window.clearInterval(poll)
  }, [props.running, router])

  function act(work: () => Promise<{ ok: boolean; message?: string }>, kind: "search" | "save" = "save") {
    setMessage("")
    setOperation(kind)
    startTransition(async () => {
      try {
        const result = await work()
        if (!result.ok) setMessage(result.message ?? "Не удалось сохранить изменения.")
        router.refresh()
      } catch {
        setMessage("Запрос прервался. Проверьте сохранённый черновик.")
        router.refresh()
      } finally {
        setOperation(null)
      }
    })
  }
  function saveInputs(website = input.website) {
    const values = { ...input, website, links: links.split(/\s+/).filter(Boolean) }
    const parsed = inputSchema.safeParse(values)
    if (!parsed.success) {
      setMessage("Проверьте обязательные поля и ссылки HTTPS.")
      return
    }
    act(async () => {
      const result = await saveResearchInputs(props.projectId, props.revision, parsed.data)
      if (result.ok) {
        setInput(parsed.data)
        setLinks(parsed.data.links.join("\n"))
      }
      return result
    })
  }
  function run(skip = false) {
    if (draftId) act(() => runBusinessResearch(draftId, props.revision, crypto.randomUUID(), skip), "search")
  }
  function edit(key: FieldKey, mode: "edit" | "confirm" | "unknown", value?: unknown) {
    if (draftId) act(() => saveResearchField(draftId, props.revision, { key, mode, value }))
  }

  return <main className="mx-auto max-w-5xl space-y-6 p-2 sm:p-4">
    <header className="space-y-2">
      <Link href={props.projectId ? "/company" : "/"} className="text-sm underline">Назад</Link>
      <h1 className="font-heading text-2xl">AI Business Research</h1>
      <p className="text-sm text-muted-foreground">Заполните вводные, проверьте черновик и перенесите подтверждённые ответы в анкету.</p>
    </header>
    <form className="space-y-3 rounded-xl border p-4" onSubmit={(e) => { e.preventDefault(); saveInputs() }}>
      <h2 className="font-semibold">Вводные о компании</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {([
          ["name", "Название компании", 100], ["region", "Город или регион", 200],
          ["activity", "Вид деятельности", 200], ["goal", "Основная бизнес-цель", 1000],
          ["website", "Сайт (необязательно)", 500],
        ] as const).map(([key, title, max]) => <div key={key} className="space-y-1">
          <Label htmlFor={key}>{title}</Label>
          <Input id={key} required={key !== "website"} type={key === "website" ? "url" : "text"} maxLength={max}
            value={input[key]} onChange={(e) => setInput({ ...input, [key]: e.target.value })} disabled={busy} />
        </div>)}
        <div className="space-y-1">
          <Label htmlFor="links">Карты и соцсети (до 6 ссылок HTTPS)</Label>
          <Textarea id="links" value={links} maxLength={3005} onChange={(e) => setLinks(e.target.value)} disabled={busy} />
        </div>
      </div>
      <Button type="submit" disabled={busy} variant={props.hasInputs ? "outline" : "default"}>Сохранить вводные</Button>
    </form>
    {message && <p role="alert" className="rounded border p-3 text-sm text-destructive">{message}</p>}
    {props.hasInputs && <section className="space-y-3 rounded-xl border p-4">
      <h2 className="font-semibold">Исследование</h2>
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        {(props.running || operation === "search") && <Loader2 className="size-4 animate-spin" />}
        {props.running || operation === "search"
          ? (props.status === "generating" ? statuses.generating : "Проверяем источники о компании.")
          : props.status === "generating" ? "Предыдущий запуск прервался. Можно повторить."
          : props.status === "ambiguous" ? "Найдено несколько похожих компаний. Уточните сайт или продолжите без поиска."
          : statuses[props.status ?? ""] ?? "Вводные сохранены. Можно начать исследование."}
      </p>
      {unsavedInputs && <p className="text-sm text-muted-foreground">Сохраните изменения во вводных перед запуском.</p>}
      {props.status === "ambiguous" ? <>
        {props.candidates.map((candidate) => <div key={candidate.url} className="flex flex-wrap items-center gap-2">
          <a className="min-w-0 break-all text-sm underline" href={publicLink(candidate.url) ?? undefined}
            target="_blank" rel="noopener noreferrer">{candidate.title || candidate.url}</a>
          <Button size="sm" variant="outline" disabled={busy}
            onClick={() => { setInput({ ...input, website: candidate.url }); saveInputs(candidate.url) }}>Выбрать</Button>
        </div>)}
        <Button disabled={busy || unsavedInputs} onClick={() => run(true)}>Продолжить без поиска</Button>
      </> : <Button onClick={() => run()} disabled={busy || unsavedInputs}>
        <Sparkles className="size-4" /> {props.status ? "Повторить исследование" : "Заполнить с ИИ"}
      </Button>}
    </section>}
    {props.hasInputs && <>
      {props.questions.length > 0 && <section className="space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">Уточняющие вопросы</h2>
        {props.questions.map((question) => <form key={question.key} className="space-y-2 border-t pt-3" onSubmit={(e) => {
          e.preventDefault()
          edit(question.key, "edit", parseText(question.key, String(new FormData(e.currentTarget).get("answer") ?? "")))
        }}>
          <Label htmlFor={`question-${question.key}`}>{question.text}</Label>
          <div className="flex flex-wrap gap-2">
            {question.options.map((option, index) => <Button key={index} type="button" size="sm" variant="outline" disabled={busy}
              onClick={() => edit(question.key, "edit", parseText(question.key, option))}>{option}</Button>)}
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => edit(question.key, "unknown")}>Не знаю</Button>
          </div>
          <div className="flex flex-wrap gap-2 sm:flex-nowrap">
            <Input id={`question-${question.key}`} name="answer" required maxLength={1200} />
            <Button type="submit" size="sm" disabled={busy}>Сохранить</Button>
          </div>
        </form>)}
      </section>}
      <section className="space-y-4">
        <h2 className="font-semibold">Черновик анкеты</h2>
        {sections.map((section) => <details key={section.title} className="rounded-xl border p-3" open={section.title === "Компания" || undefined}>
          <summary className="cursor-pointer font-medium">{section.title}</summary>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            {(Object.entries(section.fields) as [FieldKey, string][]).map(([name, title]) =>
              <FieldEditor key={`${name}-${props.fields[name].updatedAt}`} name={name} title={title} field={props.fields[name]} disabled={busy}
                sources={props.sources} save={(value) => edit(name, "edit", value)}
                confirm={() => edit(name, "confirm")} unknown={() => edit(name, "unknown")} />)}
          </div>
        </details>)}
      </section>
      {!!props.sources.length && <section className="space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">Источники</h2>
        {props.sources.map((source) => <div key={source.id} className="break-words text-sm">
          <a className="underline" href={publicLink(source.url) ?? undefined} target="_blank" rel="noopener noreferrer">{source.title || source.url}</a>
          <p className="text-muted-foreground">{source.kind === "market" ? "Рынок" : "Компания"} · {source.excerpt}</p>
        </div>)}
      </section>}
      <div className="space-y-2 rounded-xl border p-4">
        {conflict && <label className="flex gap-2 text-sm">
          <input type="checkbox" checked={acceptUpdate} onChange={(e) => setAcceptUpdate(e.target.checked)} />
          <span>Анкета проекта менялась после создания черновика. Я сверил изменения и хочу применить подтверждённые поля.</span>
        </label>}
        <Button disabled={busy || unsavedInputs || (conflict && !acceptUpdate)} onClick={() => {
          if (!draftId) return
          act(async () => {
            const result = await applyResearchProfile(draftId, props.revision, props.projectVersion)
            if (result.ok) {
              setActiveProjectId(result.projectId)
              router.push("/company")
            }
            return result
          })
        }}>Применить подтверждённые ответы</Button>
      </div>
    </>}
  </main>
}

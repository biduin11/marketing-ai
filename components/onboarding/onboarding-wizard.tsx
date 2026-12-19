"use client"

import Link from "next/link"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, ChevronRight } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { createProject } from "@/lib/actions/projects"
import { setActiveProject } from "@/lib/actions/active-project"

const STEPS = ["Компания", "Цели", "Детали"] as const

interface FormData {
  name: string
  niche: string
  budget: string
  goals: string
  website: string
  competitors: string
}

export function OnboardingWizard() {
  const router = useRouter()
  const [manual, setManual] = useState(false)
  const [step, setStep] = useState(0)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState<FormData>({
    name: "",
    niche: "",
    budget: "",
    goals: "",
    website: "",
    competitors: "",
  })

  function set(key: keyof FormData, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function next() {
    if (step === 0 && !form.name.trim()) {
      toast.error("Введите название компании")
      return
    }
    setStep((s) => s + 1)
  }

  async function submit() {
    setLoading(true)
    try {
      const result = await createProject({
        name: form.name.trim(),
        niche: form.niche || undefined,
        website: form.website || undefined,
        goals: form.goals || undefined,
        budget: form.budget ? Number(form.budget) : undefined,
        competitors: form.competitors
          ? form.competitors.split(",").map((c) => c.trim()).filter(Boolean)
          : undefined,
      })

      if (!result.success) {
        toast.error(result.error)
        return
      }

      await setActiveProject(result.data.id)
      toast.success("Проект создан")
      router.push("/company")
      router.refresh()
    } catch {
      toast.error("Не удалось создать проект")
    } finally {
      setLoading(false)
    }
  }

  if (!manual) {
    return <div className="w-full max-w-md space-y-4 rounded-xl border bg-card p-5 sm:p-8">
      <h1 className="text-2xl font-semibold">Первый проект</h1>
      <p className="text-sm text-muted-foreground">Укажите название компании и цели. Можно поручить ИИ подготовку черновика и проверить его перед сохранением.</p>
      <Link className={buttonVariants({className: "w-full min-h-[50px]"})} href="/business-research">
        Заполнить с ИИ
      </Link>
      <Button variant="outline" className="w-full" onClick={() => setManual(true)}>Заполнить самостоятельно</Button>
    </div>
  }

  return (
    <div className="mx-auto w-full max-w-md">
      {/* Header */}
      <h1 className="mb-6 text-center text-2xl font-semibold" aria-live="polite">
        {STEPS[step]} · шаг {step + 1} из 3
      </h1>
      <div className="mb-8 flex items-center justify-center gap-2">
        {STEPS.map((label, i) => (
          <div key={i} className="flex items-center gap-2">
            <div className="flex flex-col items-center gap-1">
              <div
                className={`flex size-7 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                  i < step
                    ? "bg-foreground text-background"
                    : i === step
                    ? "bg-foreground text-background"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {i < step ? "✓" : i + 1}
              </div>
              <span className="text-xs text-muted-foreground">{label}</span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`mb-4 h-px w-8 ${i < step ? "bg-foreground" : "bg-muted"}`} />
            )}
          </div>
        ))}
      </div>

      {/* Card */}
      <form className="rounded-xl border bg-card p-4 sm:p-6" onSubmit={(event) => {
        event.preventDefault()
        if (!loading) {
          if (step < 2) next()
          else void submit()
        }
      }}>
        {step === 0 && (
          <div className="space-y-4">
            <div>
              <Label htmlFor="name" className="mb-1.5 block text-sm">
                Название компании <span className="text-danger">*</span>
              </Label>
              <Input
                id="name" required maxLength={100}
                placeholder="Например: «Альфа Маркетинг»"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                autoFocus
              />
            </div>
            <div>
              <Label htmlFor="niche" className="mb-1.5 block text-sm">
                Ниша / отрасль
              </Label>
              <Input
                id="niche" maxLength={200}
                placeholder="Например, производство мебели"
                value={form.niche}
                onChange={(e) => set("niche", e.target.value)}
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <Label htmlFor="goals" className="mb-1.5 block text-sm">
                Маркетинговые цели
              </Label>
              <Textarea
                id="goals" maxLength={1000}
                placeholder="Например, получить 30 заявок на замер за месяц"
                value={form.goals}
                onChange={(e) => set("goals", e.target.value)}
                rows={3}
              />
            </div>
            <div>
              <Label htmlFor="budget" className="mb-1.5 block text-sm">
                Ежемесячный маркетинговый бюджет (₽)
              </Label>
              <Input
                id="budget"
                type="number"
                min="0"
                placeholder="100000"
                value={form.budget}
                onChange={(e) => set("budget", e.target.value)}
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <Label htmlFor="website" className="mb-1.5 block text-sm">
                Сайт
              </Label>
              <Input
                id="website" type="url"
                placeholder="https://example.com"
                value={form.website}
                onChange={(e) => set("website", e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="competitors" className="mb-1.5 block text-sm">
                Конкуренты (через запятую)
              </Label>
              <Input
                id="competitors"
                placeholder="Компания А, Компания Б, Компания В"
                value={form.competitors}
                onChange={(e) => set("competitors", e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="mt-6 flex justify-between gap-3">
          <Button type="button" disabled={loading} variant="outline" size="sm" onClick={() => step === 0 ? setManual(false) : setStep((s) => s - 1)}>
              Назад
            </Button>
          {step < 2 ? (
            <Button type="submit" size="sm">
              Далее <ChevronRight className="size-3.5" />
            </Button>
          ) : (
            <Button type="submit" size="sm" disabled={loading}>
              {loading && <Loader2 className="size-3.5 animate-spin" />}
              Создать проект
            </Button>
          )}
        </div>
      </form>
    </div>
  )
}

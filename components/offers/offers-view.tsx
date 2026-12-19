"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { FilePenLine, RefreshCw, Loader2, Tag, BookOpen, Megaphone, Gift } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/empty-state"
import { StatCard, StatRow } from "@/components/shared/stat-card"
import { runOffer } from "@/lib/actions/ai"
import type { Offer } from "@/lib/ai/schemas/offer"
import { OFFER_TYPE_META, TONE_CLASSES } from "@/lib/status-variants"
import { cn } from "@/lib/utils"

interface OffersViewProps {
  projectId: string
  offer: Offer | null
  version: number | null
}

export function OffersView({ projectId, offer, version }: OffersViewProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function generate(force: boolean) {
    setLoading(true)
    try {
      const result = await runOffer(projectId, force)
      if (!result.success) {
        toast.error(result.error)
        return
      }
      toast.success(force ? "Офферы обновлены" : "Офферы готовы")
      router.refresh()
    } catch {
      toast.error("Не удалось сгенерировать офферы")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-h2 text-foreground">Офферы</h1>
          <p className="text-sm text-muted-foreground">
            УТП, акции, спецпредложения и лид-магниты
            {version && <span className="ml-2 text-xs">· версия {version}</span>}
          </p>
        </div>
        {offer ? (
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
              <FilePenLine className="size-3.5" />
            )}
            Подготовить офферы
          </Button>
        )}
      </div>

      {!offer ? (
        <div className="flex items-center justify-center">
          <EmptyState
            icon={Tag}
            title="Офферы не созданы"
            description="Опишите продукт и аудиторию в карточке компании. Эти данные помогут подобрать аргументы для покупателей."
          />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Метрик-строка — фирменный приём эталона (#1) */}
          <StatRow cols={4}>
            <StatCard
              label="Офферов"
              value={offer.offers.length}
              sub="всего"
              icon={Tag}
            />
            <StatCard
              label="Акций"
              value={offer.offers.filter((o) => o.type === "promotion").length}
              sub="активных"
              icon={Megaphone}
              tone="warning"
            />
            <StatCard
              label="Спецпредложений"
              value={offer.offers.filter((o) => o.type === "special").length}
              sub="в наборе"
              icon={Gift}
              tone="success"
            />
            <StatCard
              label="Лид-магнитов"
              value={offer.leadMagnets.length}
              sub="для привлечения"
              icon={BookOpen}
            />
          </StatRow>

          {/* USP + Tagline — с иконкой-в-чипе (#3) */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-foreground text-background">
                <FilePenLine className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Главное УТП
                </p>
                <p className="font-heading text-h2 leading-snug text-foreground">{offer.usp}</p>
                {offer.tagline && (
                  <p className="mt-3 inline-block rounded-full border border-border bg-muted px-3 py-1 text-sm text-muted-foreground">
                    {offer.tagline}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Offers grid */}
          {offer.offers.length > 0 && (
            <div>
              <div className="mb-3 flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-muted">
                  <Tag className="size-4 text-muted-foreground" />
                </span>
                <h3 className="text-sm font-semibold text-foreground">Офферы</h3>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {offer.offers.map((o, i) => {
                  const meta = OFFER_TYPE_META[o.type]
                  const tone = TONE_CLASSES[meta.tone]
                  const Icon = meta.icon
                  return (
                    <div
                      key={i}
                      className={cn(
                        "rounded-2xl border p-6 shadow-sm",
                        tone.bg,
                        tone.border
                      )}
                    >
                      <div className="mb-3 flex items-center gap-2">
                        <span className={cn("flex items-center gap-1 text-xs font-medium", tone.text)}>
                          <Icon className="size-4" />
                          {meta.label}
                        </span>
                        <span className="rounded border border-border bg-card px-1.5 py-0.5 text-xs text-muted-foreground">
                          {o.target}
                        </span>
                      </div>
                      <p className="mb-1 text-sm font-semibold text-foreground">
                        {o.title}
                      </p>
                      <p className="mb-3 text-sm text-muted-foreground">
                        {o.description}
                      </p>
                      <p className="text-sm font-medium text-foreground">
                        → {o.cta}
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Lead magnets */}
          {offer.leadMagnets.length > 0 && (
            <div>
              <div className="mb-3 flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-muted">
                  <BookOpen className="size-4 text-muted-foreground" />
                </span>
                <h3 className="text-sm font-semibold text-foreground">Лид-магниты</h3>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {offer.leadMagnets.map((lm, i) => (
                  <div
                    key={i}
                    className="rounded-2xl border border-border bg-card p-6 shadow-sm"
                  >
                    <div className="mb-2 flex items-center gap-2">
                      <BookOpen className="size-4 text-muted-foreground" />
                      <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                        {lm.format}
                      </span>
                    </div>
                    <p className="mb-1 text-sm font-medium text-foreground">
                      {lm.title}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {lm.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

"use client"

import { useState } from "react"
import { ChevronDown, ChevronUp, CheckCircle2, Circle, ArrowRight } from "lucide-react"
import { cn } from "@/lib/utils"
import Link from "next/link"

export interface OnboardingStep {
  id: string
  label: string
  description: string
  href: string
  done: boolean
}

interface OnboardingProgressProps {
  steps: OnboardingStep[]
}

export function OnboardingProgress({ steps }: OnboardingProgressProps) {
  const [expanded, setExpanded] = useState(true)
  const doneCount = steps.filter((s) => s.done).length
  const total = steps.length
  const allDone = doneCount === total
  const percent = Math.round((doneCount / total) * 100)

  // Find next undone step
  const nextStep = steps.find((s) => !s.done)

  if (allDone) return null

  return (
    <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
      {/* Header */}
      <button
        aria-expanded={expanded}
        className="flex w-full items-center gap-3 px-4 py-4 text-left sm:px-6"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-foreground">
              Настройка проекта
            </span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              {doneCount}/{total}
            </span>
          </div>
          {/* Progress bar */}
          <div className="mt-2 h-1.5 w-full rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-brand transition-all duration-500"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        )}
      </button>

      {/* Steps */}
      {expanded && (
        <div className="grid gap-1 border-t p-2 sm:grid-cols-2 xl:grid-cols-3">
          {steps.map((step) => (
            <Link
              href={step.href}
              key={step.id}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-3 transition-colors",
                !step.done && step.id === nextStep?.id
                  ? "bg-brand-subtle hover:underline"
                  : "hover:bg-muted/50"
              )}
            >
              {step.done ? (
                <CheckCircle2 className="size-4 shrink-0 text-success" />
              ) : (
                <Circle className="size-4 shrink-0 text-muted-foreground" />
              )}
              <div className="flex-1 min-w-0">
                <p
                  className={cn(
                    "text-sm font-medium",
                    step.done ? "text-muted-foreground line-through" : "text-foreground"
                  )}
                >
                  {step.label}
                </p>
                {!step.done && (
                  <p className="text-xs text-muted-foreground">{step.description}</p>
                )}
              </div>
              {!step.done && <ArrowRight className="size-4 shrink-0 text-muted-foreground" />}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

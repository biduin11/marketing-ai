import Link from "next/link"
import { PLAN_LIMITS } from "@/lib/config/plans"
import { buttonVariants } from "@/components/ui/button"

interface UpgradeGateProps {
  reason?: string
  title?: string
  className?: string
  /** @deprecated kept for backward compat */
  used?: number
  /** @deprecated kept for backward compat */
  limit?: number
}

export function UpgradeGate({
  reason,
  title = "Нужен Pro",
  className,
}: UpgradeGateProps) {
  return (
    <div className={`rounded-2xl border border-border bg-warning/10 p-5 ${className ?? ""}`}>
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {reason ?? `На тарифе Free доступно генераций в месяц — ${PLAN_LIMITS.FREE.maxGenerationsPerMonth}. Чтобы вести несколько проектов, выберите Pro или Max.`}
          </p>
          <Link href="/settings" className={buttonVariants({size: "sm", className: "mt-3"})}>Сравнить тарифы</Link>
        </div>
      </div>
    </div>
  )
}

import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center w-full rounded-xl border border-border bg-card px-5 py-10 sm:py-14 text-center",
        className
      )}
    >
      {Icon && (
        <div className="mb-4">
          <Icon className="size-6 text-muted-foreground" />
        </div>
      )}
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {description && (
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="mt-5 max-w-full">{action}</div>}
    </div>
  )
}

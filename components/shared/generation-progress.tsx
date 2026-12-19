import { CheckCircle, Loader2, XCircle } from "lucide-react"

interface GenerationProgressProps {
  label: string
  completed?: boolean
  error?: string | null
}

export function GenerationProgress({ label, completed, error }: GenerationProgressProps) {
  return (
    <div
      role={error ? "alert" : "status"}
      className="flex items-center gap-3 rounded-lg border bg-card p-4 text-sm"
    >
      {error ? (
        <XCircle className="size-4 shrink-0 text-danger" aria-hidden="true" />
      ) : completed ? (
        <CheckCircle className="size-4 shrink-0 text-success" aria-hidden="true" />
      ) : (
        <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
      )}
      {error || (completed ? "Анализ завершён" : label)}
    </div>
  )
}

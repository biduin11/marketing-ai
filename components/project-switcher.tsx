"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { ChevronsUpDown, FolderOpen, Check } from "lucide-react"
import { toast } from "sonner"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { setActiveProject } from "@/lib/actions/active-project"
import { cn } from "@/lib/utils"

export interface ProjectListItem {
  id: string
  name: string
  niche: string | null
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED"
}

interface ProjectSwitcherProps {
  projects: ProjectListItem[]
  activeProjectId: string | null
}

export function ProjectSwitcher({
  projects,
  activeProjectId,
}: ProjectSwitcherProps) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const activeProject = projects.find((p) => p.id === activeProjectId)

  function handleSelect(id: string) {
    if (pending || id === activeProjectId) return
    startTransition(async () => {
      try {
        await setActiveProject(id)
        router.refresh()
      } catch {
        toast.error("Не удалось переключить проект. Попробуйте ещё раз.")
      }
    })
  }

  return (
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={pending}
          aria-label={`Сменить проект. Выбран ${activeProject?.name ?? "проект не выбран"}`}
          className={cn(
            "flex min-w-0 h-11 lg:h-9 max-w-full sm:max-w-72 items-center gap-1.5 rounded-lg border border-border",
            "bg-transparent px-2.5 text-sm whitespace-nowrap transition-colors",
            "outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            "hover:bg-muted"
          )}
        >
          <FolderOpen className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate text-foreground">
            {pending ? "Переключение…" : activeProject?.name ?? "Выберите проект"}
          </span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>

        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Проекты</DropdownMenuLabel>
            {projects.map((project) => (
              <DropdownMenuItem
                key={project.id}
                onClick={() => handleSelect(project.id)}
                className={cn("py-2", activeProjectId === project.id && "bg-accent")}
              >
                <span className="min-w-0 flex-1 whitespace-normal">{project.name}</span>
                {activeProjectId === project.id && <Check className="size-4" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

  )
}

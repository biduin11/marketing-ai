"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ProjectSwitcher, type ProjectListItem } from "@/components/project-switcher"
import { NewProjectDialog } from "@/components/new-project-dialog"
import { AiChatPanel } from "@/components/ai-chat/ai-chat-panel"
import { Brand } from "@/components/brand"

interface AppHeaderProps {
  children: React.ReactNode
  projects: ProjectListItem[]
  activeProjectId: string | null
}

export function AppHeader({ children, projects, activeProjectId }: AppHeaderProps) {
  const pathname = usePathname()
  return (
    <header className="flex h-16 shrink-0 items-center gap-1 border-b bg-card px-2 sm:gap-3 sm:px-6 xl:px-8">
      {children}
      {projects.length ? (
        <>
          <ProjectSwitcher projects={projects} activeProjectId={activeProjectId} />
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-3">
            <NewProjectDialog />
            {activeProjectId && <AiChatPanel key={activeProjectId} activeProjectId={activeProjectId} />}
          </div>
        </>
      ) : <>
        <span className="lg:hidden"><Brand /></span>
        {pathname !== "/" && <Link className="ml-auto rounded-md border px-3 py-3 text-sm hover:bg-muted" href="/">Создать проект</Link>}
      </>}
    </header>
  )
}

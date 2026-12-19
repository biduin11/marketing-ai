"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { Menu } from "lucide-react"
import { Dialog } from "@base-ui/react/dialog"
import { AppSidebar } from "@/components/app-sidebar"
import { AppHeader } from "@/components/app-header"
import type { ProjectListItem } from "@/components/project-switcher"

interface AppShellProps {
  userEmail?: string | null
  userName?: string | null
  projects: ProjectListItem[]
  activeProjectId: string | null
  children: React.ReactNode
}

export function AppShell({ userEmail, userName, projects, activeProjectId, children }: AppShellProps) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 64rem)")
    const close = () => { if (wide.matches) setOpen(false) }
    wide.addEventListener("change", close)
    return () => wide.removeEventListener("change", close)
  }, [])

  return (
    <div className="flex h-dvh overflow-hidden">
      <a href="#workspace" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card focus:p-3">К содержанию</a>
      <AppSidebar userEmail={userEmail} userName={userName} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader projects={projects} activeProjectId={activeProjectId}>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-muted lg:hidden" aria-label="Открыть меню">
              <Menu className="size-5" />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/40" />
              <Dialog.Popup className="fixed inset-y-0 left-0 z-50 w-72 max-w-[90vw]">
                <Dialog.Title className="sr-only">Меню</Dialog.Title>
                <AppSidebar userEmail={userEmail} userName={userName} mobileOpen onMobileClose={() => setOpen(false)} />
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </AppHeader>
        <main key={pathname + activeProjectId} id="workspace" tabIndex={-1}
          className="min-h-0 flex-1 overflow-y-auto p-4 pb-[max(2rem,env(safe-area-inset-bottom))] md:p-6 xl:p-8">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  )
}

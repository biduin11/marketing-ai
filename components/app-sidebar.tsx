"use client"

import { Brand } from "@/components/brand"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { signOut } from "next-auth/react"
import { LogOut, PanelLeftClose, PanelLeftOpen, X } from "lucide-react"
import { navGroups } from "@/lib/nav"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { useSyncExternalStore } from "react"

const COLLAPSED_KEY = "sidebar-collapsed"
const COLLAPSED_EVENT = "sidebar-collapsed-change"

function subscribeToCollapsedState(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange)
  window.addEventListener(COLLAPSED_EVENT, onStoreChange)
  return () => {
    window.removeEventListener("storage", onStoreChange)
    window.removeEventListener(COLLAPSED_EVENT, onStoreChange)
  }
}

function getCollapsedSnapshot(): boolean {
  return localStorage.getItem(COLLAPSED_KEY) === "1"
}

function getCollapsedServerSnapshot(): boolean {
  return false
}

interface AppSidebarProps {
  userEmail?: string | null
  userName?: string | null
  mobileOpen?: boolean
  onMobileClose?: () => void
}

export function AppSidebar({
  userEmail,
  userName,
  mobileOpen = false,
  onMobileClose,
}: AppSidebarProps) {
  const pathname = usePathname()
  const collapsed = useSyncExternalStore(
    subscribeToCollapsedState,
    getCollapsedSnapshot,
    getCollapsedServerSnapshot
  )
  // На мобильном overlay всегда показывает полный список — collapsed влияет только на десктоп-ширину
  const hideLabels = collapsed && !mobileOpen

  function toggle() {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? "0" : "1")
    window.dispatchEvent(new Event(COLLAPSED_EVENT))
  }

  return (
    <aside
      className={cn(
        "h-dvh shrink-0 flex-col border-r bg-sidebar",
        mobileOpen ? "flex w-full" : "hidden lg:flex",
        !mobileOpen && (collapsed ? "w-16" : "w-60")
      )}
    >
      <div className="flex h-16 shrink-0 items-center gap-2 border-b px-3">
        {!hideLabels && <Brand />}
        {mobileOpen ? (
          <button onClick={onMobileClose} className="ml-auto grid size-11 place-items-center" aria-label="Закрыть меню">
            <X className="size-5" />
          </button>
        ) : (
          <button
            onClick={toggle}
            className={cn("grid size-9 place-items-center rounded-md text-sidebar-primary hover:bg-muted", collapsed ? "mx-auto" : "ml-auto")}
            title={collapsed ? "Развернуть меню" : "Свернуть меню"}
            aria-expanded={!collapsed}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        )}
      </div>
      <nav aria-label="Разделы" className="flex-1 overflow-y-auto overscroll-contain p-2">
        {navGroups.map((group, gi) => (
          <div key={gi} className={cn(gi > 0 && "mt-3")}>
            {group.label && !hideLabels && (
              <p className="mb-1 px-3 text-xs font-medium text-muted-foreground">
                {group.label}
              </p>
            )}
            {group.label && hideLabels && gi > 0 && (
              <div className="mx-3 mb-2 mt-1 border-t border-sidebar-border" />
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href)
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      aria-label={hideLabels ? item.label : undefined}
                      title={hideLabels ? item.label : undefined}
                      onClick={onMobileClose}
                      className={cn(
                        "flex min-h-11 items-center gap-2.5 rounded-md px-3 py-1.5 text-sm transition-colors lg:min-h-9",
                        hideLabels && "justify-center",
                        isActive
                          ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground [&_svg]:text-brand"
                          : "text-sidebar-primary hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                      )}
                    >
                      <item.icon className="size-4 shrink-0" />
                      {!hideLabels && <span className="truncate">{item.label}</span>}
                      {!hideLabels && item.badge && (
                        <span className="ml-auto flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* User */}
      <div className="border-t border-sidebar-border p-3">
        <div
          className={cn(
            "flex items-center gap-2 rounded-full px-2 py-1.5",
            hideLabels && "justify-center px-0"
          )}
        >
          {!hideLabels && <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-sm font-semibold">
            {(userName ?? userEmail ?? "U").charAt(0).toUpperCase()}
          </div>}
          {!hideLabels && (
            <div className="min-w-0 flex-1">
              {userName && (
                <p className="truncate text-xs font-medium text-foreground">
                  {userName}
                </p>
              )}
              <p className="truncate text-xs text-sidebar-primary">
                {userEmail ?? ""}
              </p>
            </div>
          )}
          <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => signOut({ redirectTo: "/login" })}
              aria-label="Выйти" title="Выйти"
              className="text-sidebar-primary hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <LogOut className="size-3.5" />
            </Button>
        </div>
      </div>
    </aside>
  )
}

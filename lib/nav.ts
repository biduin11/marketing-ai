import {
  BarChart3,
  Bell,
  Compass,
  Files,
  Building2,
  CalendarDays,
  ChartLine,
  ClipboardCheck,
  ClipboardList,
  Crosshair,
  Home,
  LayoutList,
  Settings,
  Star,
  Tag,
  Users,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"

export interface NavItem {
  label: string
  href: string
  icon: LucideIcon
  badge?: string
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const navGroups: NavGroup[] = [
  {
    label: "",
    items: [
      { label: "Обзор", href: "/", icon: Home },
      { label: "Уведомления", href: "/inbox", icon: Bell },
    ],
  },
  {
    label: "Исследования",
    items: [
      { label: "Аудит", href: "/audit", icon: ClipboardCheck },
      { label: "Компания", href: "/company", icon: Building2 },
      { label: "Конкуренты", href: "/competitors", icon: Crosshair },
      { label: "Аудитория", href: "/audience", icon: Users },
      { label: "Офферы", href: "/offers", icon: Tag },
    ],
  },
  {
    label: "Планирование",
    items: [
      { label: "AI Директор", href: "/director", icon: Compass },
      { label: "Стратегия", href: "/strategy", icon: ChartLine },
      { label: "Спринт", href: "/sprint", icon: CalendarDays },
    ],
  },
  {
    label: "Материалы",
    items: [
      { label: "Контент", href: "/content", icon: LayoutList },
      { label: "Брифы", href: "/briefs", icon: ClipboardList },
    ],
  },
  {
    label: "Результаты",
    items: [
      { label: "Аналитика", href: "/analytics", icon: BarChart3 },
      { label: "Отчёты", href: "/reports", icon: Files },
      { label: "Репутация", href: "/reputation", icon: Star },
    ],
  },
  {
    label: "",
    items: [
      { label: "Настройки", href: "/settings", icon: Settings },
    ],
  },
]

// Flat list for backward compat
export const navItems: NavItem[] = navGroups.flatMap((g) => g.items)

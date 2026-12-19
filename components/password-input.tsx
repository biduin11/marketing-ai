"use client"

import { useState, type ComponentProps } from "react"
import { Eye, EyeOff } from "lucide-react"
import { Input } from "@/components/ui/input"

export function PasswordInput(props: ComponentProps<"input">) {
  const [visible, setVisible] = useState(false)
  const label = visible ? "Скрыть пароль" : "Показать пароль"
  return (
    <div className="relative">
      <Input {...props} type={visible ? "text" : "password"} className="h-11 pr-12" />
      <button type="button" disabled={props.disabled} aria-label={label} title={label}
        onClick={() => setVisible(!visible)}
        className="absolute inset-y-0 right-0 grid size-11 place-items-center rounded-md text-muted-foreground hover:text-foreground">
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

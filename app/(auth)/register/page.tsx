"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PasswordInput } from "@/components/password-input"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { registerSchema } from "@/lib/validations/auth"
import { registerUser } from "@/lib/actions/auth"

interface FormErrors {
  name?: string[]
  email?: string[]
  password?: string[]
}

export default function RegisterPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FormErrors>({})
  const [form, setForm] = useState({ name: "", email: "", password: "" })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    setFieldErrors({})

    const parsed = registerSchema.safeParse(form)
    if (!parsed.success) {
      setFieldErrors(
        parsed.error.flatten().fieldErrors as FormErrors
      )
      document.getElementById(Object.keys(parsed.error.flatten().fieldErrors)[0])?.focus()
      return
    }

    setLoading(true)
    try {
      const result = await registerUser(parsed.data)
      if (!result.success) {
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors as FormErrors)
        } else {
          toast.error(result.error)
        }
        return
      }
      toast.success("Аккаунт создан! Войдите в систему.")
      router.push("/login")
    } catch {
      toast.error("Произошла ошибка. Попробуйте ещё раз.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Создать аккаунт</h1>

      <form noValidate onSubmit={handleSubmit} aria-busy={loading} className="space-y-4">
        {/* Name */}
        <div className="space-y-1.5">
          <Label htmlFor="name">Имя</Label>
          <Input
            id="name" required maxLength={120}
            placeholder="Иван Иванов"
            autoComplete="name"
            value={form.name}
            onChange={(e) =>
              setForm((f) => ({ ...f, name: e.target.value }))
            }
            aria-invalid={!!fieldErrors.name}
            aria-describedby={fieldErrors.name ? "name-error" : undefined}
            disabled={loading}
          />
          {fieldErrors.name?.[0] && (
            <p role="alert" id="name-error" className="text-sm text-danger">{fieldErrors.name[0]}</p>
          )}
        </div>

        {/* Email */}
        <div className="space-y-1.5">
          <Label htmlFor="email">Электронная почта</Label>
          <Input
            id="email" required maxLength={254}
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            value={form.email}
            onChange={(e) =>
              setForm((f) => ({ ...f, email: e.target.value }))
            }
            aria-invalid={!!fieldErrors.email}
            aria-describedby={fieldErrors.email ? "email-error" : undefined}
            disabled={loading}
          />
          {fieldErrors.email?.[0] && (
            <p role="alert" id="email-error" className="text-sm text-danger">{fieldErrors.email[0]}</p>
          )}
        </div>

        {/* Password */}
        <div className="space-y-1.5">
          <Label htmlFor="password">Пароль</Label>
          <PasswordInput
            id="password" required maxLength={72}
            autoComplete="new-password"
            value={form.password}
            onChange={(e) =>
              setForm((f) => ({ ...f, password: e.target.value }))
            }
            aria-invalid={!!fieldErrors.password}
            aria-describedby={fieldErrors.password ? "password-error" : "password-hint"}
            disabled={loading}
          />
          <p id="password-hint" className="text-xs text-muted-foreground">Не менее 8 символов</p>
          {fieldErrors.password?.[0] && (
            <p role="alert" id="password-error" className="text-sm text-danger">{fieldErrors.password[0]}</p>
          )}
        </div>

        <Button type="submit" className="mt-2 min-h-11 w-full" disabled={loading}>
          {loading && <Loader2 className="size-3.5 animate-spin" />}
          Создать аккаунт
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Уже есть аккаунт?{" "}
        <Link href="/login" className="inline-block py-2 font-semibold text-foreground underline underline-offset-4">
          Войти
        </Link>
      </p>
    </>
  )
}

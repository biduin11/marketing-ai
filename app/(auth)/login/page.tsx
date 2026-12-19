"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { signIn } from "next-auth/react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PasswordInput } from "@/components/password-input"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { loginSchema } from "@/lib/validations/auth"

interface FormErrors {
  email?: string[]
  password?: string[]
}

export default function LoginPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FormErrors>({})
  const [form, setForm] = useState({ email: "", password: "" })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    setError(null)
    setFieldErrors({})

    const parsed = loginSchema.safeParse(form)
    if (!parsed.success) {
      setFieldErrors(
        parsed.error.flatten().fieldErrors as FormErrors
      )
      document.getElementById(Object.keys(parsed.error.flatten().fieldErrors)[0])?.focus()
      return
    }

    setLoading(true)
    try {
      const result = await signIn("credentials", {
        email: parsed.data.email,
        password: parsed.data.password,
        redirect: false,
      })

      if (result?.error) {
        setError("Проверьте адрес почты и пароль.")
      } else {
        router.replace("/")
        router.refresh()
      }
    } catch {
      setError("Произошла ошибка. Попробуйте ещё раз.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Войти в аккаунт</h1>

      <form noValidate onSubmit={handleSubmit} aria-busy={loading} className="space-y-4">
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
            id="password" required maxLength={1024}
            autoComplete="current-password"
            value={form.password}
            onChange={(e) =>
              setForm((f) => ({ ...f, password: e.target.value }))
            }
            aria-invalid={!!fieldErrors.password}
            aria-describedby={fieldErrors.password ? "password-error" : undefined}
            disabled={loading}
          />
          {fieldErrors.password?.[0] && (
            <p role="alert" id="password-error" className="text-sm text-danger">{fieldErrors.password[0]}</p>
          )}
        </div>

        {/* Global error */}
        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" className="mt-2 min-h-11 w-full" disabled={loading}>
          {loading && <Loader2 className="size-3.5 animate-spin" />}
          Войти
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Нет аккаунта?{" "}
        <Link href="/register" className="inline-block py-2 font-semibold text-foreground underline underline-offset-4">
          Зарегистрироваться
        </Link>
      </p>
    </>
  )
}

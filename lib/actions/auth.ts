"use server"

import bcrypt from "bcryptjs"
import { headers } from "next/headers"
import { reserveAuthAttempt } from "@/lib/security/auth-rate-limit"
import { prisma } from "@/lib/prisma"
import { registerSchema } from "@/lib/validations/auth"
import type { RegisterInput } from "@/lib/validations/auth"

type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> }

export async function registerUser(
  input: RegisterInput
): Promise<ActionResult<{ email: string }>> {
  const parsed = registerSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: "Ошибка валидации",
      fieldErrors: parsed.error.flatten().fieldErrors as Record<
        string,
        string[]
      >,
    }
  }

  const { name, email, password } = parsed.data

  if (!await reserveAuthAttempt("register", await headers(), email)) {
    return { success: false, error: "Слишком много попыток. Попробуйте позже." }
  }
  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return {
      success: false,
      error: "Пользователь с таким email уже существует",
      fieldErrors: { email: ["Email уже занят"] },
    }
  }

  const passwordHash = await bcrypt.hash(password, 12)

  try {
    await prisma.user.create({ data: { name, email, passwordHash } })
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return { success: false, error: "Пользователь с таким email уже существует" }
    }
    throw error
  }

  return { success: true, data: { email } }
}

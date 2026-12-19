import { z } from "zod"

export const loginSchema = z.object({
  email: z.string().max(254).email("Введите корректный email"),
  password: z.string().min(1, "Введите пароль").max(1024),
})

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Имя должно содержать минимум 2 символа").max(120),
  email: z.string().max(254).email("Введите корректный email"),
  password: z
    .string()
    .min(8, "Пароль должен содержать минимум 8 символов")
    .max(72)
    .refine(value => new TextEncoder().encode(value).length <= 72, "Пароль должен занимать не более 72 байт"),
})

export type LoginInput = z.infer<typeof loginSchema>
export type RegisterInput = z.infer<typeof registerSchema>

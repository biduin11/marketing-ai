import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import bcrypt from "bcryptjs"
import { reserveAuthAttempt } from "@/lib/security/auth-rate-limit"
import { authConfig } from "@/auth.config"
import { prisma } from "@/lib/prisma"
import { loginSchema } from "@/lib/validations/auth"

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      async authorize(credentials, request): Promise<{
        id: string
        email: string
        name: string | null
      } | null> {
        const parsed = loginSchema.safeParse(credentials)
        if (!parsed.success) return null

        const { email, password } = parsed.data

        if (!await reserveAuthAttempt("login", request.headers, email)) return null
        const user = await prisma.user.findUnique({ where: { email } })
        // Equalize the expensive comparison even for an unknown account.
        const dummyHash = "$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxqLBZCkNsJp.oSnn5Lgn8n8zzi"
        const passwordMatch = await bcrypt.compare(password, user?.passwordHash ?? dummyHash)
        if (!user || !passwordMatch) return null

        return { id: user.id, email: user.email, name: user.name }
      },
    }),
  ],
})

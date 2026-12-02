import { createHmac } from "node:crypto"
import { isIP } from "node:net"
import { prisma } from "@/lib/prisma"

type Kind = "login" | "register"
type HeaderReader = { get(name: string): string | null }

/** Use only the platform-controlled Vercel forwarding header on Vercel.
 * For other deployments configure a trusted proxy before enabling IP limits.
 */
export function trustedIp(headers: HeaderReader): string | null {
  if (process.env.VERCEL !== "1") return null
  const raw = headers.get("x-vercel-forwarded-for")?.trim()
  return raw && isIP(raw) ? raw : null
}

export async function reserveAuthAttempt(kind: Kind, headers: HeaderReader, email: string): Promise<boolean> {
  const secret = process.env.AUTH_SECRET
  if (!secret) return false
  const ip = trustedIp(headers)
  const hash = (value: string) => createHmac("sha256", secret).update(value).digest("hex")
  const buckets = [
    { key: hash(kind + ":account:" + email.trim().toLowerCase()), limit: kind === "login" ? 10 : 3 },
    ...(ip ? [{ key: hash(kind + ":ip:" + ip), limit: kind === "login" ? 40 : 5 }] : []),
  ].sort((a, b) => a.key.localeCompare(b.key))
  const windowMs = kind === "login" ? 15 * 60_000 : 60 * 60_000
  const now = new Date()
  const window = new Date(Math.floor(now.getTime() / windowMs) * windowMs)
  return prisma.$transaction(async tx => {
    let allowed = true
    for (const bucket of buckets) {
      const result = await tx.$queryRaw<{ count: number }[]>`
        INSERT INTO "AuthRateLimit" ("key", "window", "count", "expiresAt")
        VALUES (${bucket.key}, ${window}, 1, ${new Date(window.getTime() + windowMs)})
        ON CONFLICT ("key", "window") DO UPDATE SET "count" = LEAST("AuthRateLimit"."count" + 1, 1000000)
        RETURNING "count"`
      if (!result[0] || result[0].count > bucket.limit) allowed = false
    }
    return allowed
  })
}

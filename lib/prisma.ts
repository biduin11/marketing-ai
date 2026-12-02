import { PrismaClient } from "@prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

function createPrismaClient() {
  // Defer DATABASE_URL check to query time, not module init,
  // so Next.js build can succeed without a live DB connection.
  const connectionString = process.env.DATABASE_URL ?? ""
  const adapter = new PrismaPg({ connectionString })
  return new PrismaClient({
    adapter,
    // Neon connections may need a fresh TLS handshake when requests arrive concurrently.
    transactionOptions: { maxWait: 15000, timeout: 30000 },
    log:
      process.env.NODE_ENV === "development"
        ? ["error", "warn"]
        : ["error"],
  })
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient()

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma

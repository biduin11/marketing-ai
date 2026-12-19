import { PrismaClient } from "@prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

class ConfiguredPrismaPg extends PrismaPg {
  private readonly databaseUrl: string

  constructor(databaseUrl: string) {
    const url = URL.canParse(databaseUrl) ? new URL(databaseUrl) : null
    if (url?.hostname.endsWith(".neon.tech") && url.searchParams.get("sslmode") === "require" &&
        !url.searchParams.has("uselibpqcompat")) {
      url.searchParams.set("sslmode", "verify-full")
    }
    const connectionString = url?.toString() ?? databaseUrl
    super({ connectionString, connectionTimeoutMillis: 10_000 })
    this.databaseUrl = connectionString
  }

  override async connect() {
    // Validate when Prisma opens a connection. Next.js can still build without a database.
    if (!this.databaseUrl) {
      throw new Error("DATABASE_URL is missing in this deployment. Configure the PostgreSQL connection for this environment.")
    }

    const url = URL.canParse(this.databaseUrl) ? new URL(this.databaseUrl) : null
    if (!url || !url.hostname || !["postgres:", "postgresql:"].includes(url.protocol)) {
      throw new Error("DATABASE_URL must be a PostgreSQL connection URL with a hostname.")
    }

    const host = (url.searchParams.get("host") ?? url.hostname).toLowerCase()
    if (process.env.VERCEL === "1" && /^(localhost\.?|127(?:\.\d{1,3}){3}|\[?::1\]?)$/.test(host)) {
      throw new Error("DATABASE_URL points to localhost in Vercel. Configure the remote PostgreSQL connection for this environment.")
    }

    return super.connect()
  }
}

function createPrismaClient() {
  const adapter = new ConfiguredPrismaPg(process.env.DATABASE_URL?.trim() ?? "")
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

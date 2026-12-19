import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

function reply(body: Record<string, unknown>, status: number) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } })
}

export async function GET() {
  if (process.env.VERCEL_ENV !== "preview" || process.env.VERCEL_GIT_COMMIT_REF !== "marketing-os-stabilization") {
    return reply({ ok: false }, 404)
  }
  // Reject other database endpoints before issuing even a read-only query.
  let host: string
  try { host = new URL(process.env.DATABASE_URL ?? "").hostname }
  catch { return reply({ ok: false, staging: false }, 503) }
  const expected = "ep-fragrant-water-ahe6apud.c-3.us-east-1.aws.neon.tech"
  const expectedPooler = "ep-fragrant-water-ahe6apud-pooler.c-3.us-east-1.aws.neon.tech"
  if (host !== expected && host !== expectedPooler) {
    return reply({ ok: false, staging: false }, 503)
  }
  try {
    const [row] = await prisma.$queryRaw<{ staging: boolean; usage: boolean; cutover: boolean; rate: boolean; facts: boolean }[]>`
      SELECT
        current_setting('neon.branch_id', true) = 'br-polished-glitter-ahoubz8u' AS staging,
        to_regclass('public."AiUsageAttempt"') IS NOT NULL AS usage,
        to_regclass('public."AiUsageCutover"') IS NOT NULL AS cutover,
        to_regclass('public."AuthRateLimit"') IS NOT NULL AS rate,
        (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='Metric' AND column_name IN ('sales','visits','newCustomers','grossProfit')) = 4 AS facts
    `
    if (row?.staging !== true) return reply({ ok: false, staging: false }, 503)
    const ok = row.usage && row.cutover && row.rate && row.facts
    return reply({ ok, staging: true, migrationsReady: ok }, ok ? 200 : 503)
  } catch {
    return reply({ ok: false, staging: "unverified" }, 503)
  }
}

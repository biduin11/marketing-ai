import { prisma } from "@/lib/prisma"
import type { YookassaPayment } from "@/lib/services/yookassa.service"

type SettlementStatus = "settled" | "already_settled" | "unknown_payment" | "mismatch" | "not_succeeded" | "not_pending"

export async function settlePayment(real: YookassaPayment): Promise<{ status: SettlementStatus }> {
  if (real.status !== "succeeded") return { status: "not_succeeded" }

  return prisma.$transaction(async (tx): Promise<{ status: SettlementStatus }> => {
    const payment = await tx.payment.findUnique({ where: { yookassaId: real.id } })
    if (!payment) return { status: "unknown_payment" }
    if (
      real.metadata?.userId !== payment.userId ||
      real.metadata?.plan !== payment.plan ||
      (payment.plan !== "PRO" && payment.plan !== "MAX") ||
      real.amount?.currency !== "RUB" ||
      !/^\d+\.\d{2}$/.test(real.amount.value) ||
      Math.round(Number(real.amount.value) * 100) !== payment.amount
    ) return { status: "mismatch" }

    // Serialize settlement of all payments for the same user.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${payment.userId} FOR UPDATE`
    const now = new Date()
    const claimed = await tx.payment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: { status: "SUCCEEDED", paidAt: now },
    })
    if (claimed.count !== 1) {
      const current = await tx.payment.findUniqueOrThrow({ where: { id: payment.id } })
      return { status: current.status === "SUCCEEDED" ? "already_settled" : "not_pending" }
    }

    const user = await tx.user.findUniqueOrThrow({ where: { id: payment.userId } })
    const base = user.planExpiresAt && user.planExpiresAt > now ? user.planExpiresAt : now
    const expiresAt = new Date(base.getTime() + 30 * 24 * 60 * 60 * 1000)
    await tx.user.update({
      where: { id: user.id },
      data: { plan: payment.plan, planExpiresAt: expiresAt },
    })
    await tx.payment.update({ where: { id: payment.id }, data: { expiresAt } })
    return { status: "settled" }
  }, { isolationLevel: "ReadCommitted", maxWait: 15000, timeout: 30000 })
}

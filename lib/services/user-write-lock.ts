import type { Prisma } from "@prisma/client"

export async function lockUserForWrite(tx: Prisma.TransactionClient, userId: string) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
}

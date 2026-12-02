import "server-only"
import { prisma } from "@/lib/prisma"
import type { SignalType, SignalPriority } from "@prisma/client"

export async function createInternalSignal(params: {
  projectId: string
  type: SignalType
  priority: SignalPriority
  title: string
  body: string
  action?: string
  actionHref?: string
}): Promise<void> {
  await prisma.inboxSignal.create({
    data: {
      projectId: params.projectId,
      type: params.type,
      priority: params.priority,
      title: params.title,
      body: params.body,
      action: params.action ?? null,
      actionHref: params.actionHref ?? null,
    },
  })
}

"use server"

import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { z } from "zod"
import { SignalType, SignalPriority } from "@prisma/client"
import { restoreRussianText } from "@/lib/ai/restore-russian-text"

export type InboxSignalRow = {
  id: string
  type: SignalType
  priority: SignalPriority
  title: string
  body: string
  action: string | null
  actionHref: string | null
  read: boolean
  createdAt: string
}

export async function listInboxSignals(projectId: string): Promise<InboxSignalRow[]> {
  const session = await auth()
  if (!session?.user?.id) return []

  const project = await prisma.project.findFirst({
    where: { id: projectId, userId: session.user.id },
    select: { id: true },
  })
  if (!project) return []

  const signals = await prisma.inboxSignal.findMany({
    where: { projectId },
    orderBy: [{ read: "asc" }, { createdAt: "desc" }],
    take: 50,
  })

  return signals.map((s) => ({
    ...s,
    title: s.type === "STRATEGY" ? restoreRussianText(s.title) : s.title,
    body: s.type === "STRATEGY" ? restoreRussianText(s.body) : s.body,
    createdAt: s.createdAt.toISOString(),
  }))
}

export async function countUnreadSignals(projectId: string): Promise<number> {
  const session = await auth()
  if (!session?.user?.id) return 0

  return prisma.inboxSignal.count({
    where: { projectId, read: false, project: { userId: session.user.id } },
  })
}

const markReadSchema = z.object({
  signalId: z.string().min(1),
})

export async function markSignalRead(raw: unknown): Promise<void> {
  const session = await auth()
  if (!session?.user?.id) return

  const parsed = markReadSchema.safeParse(raw)
  if (!parsed.success) return

  await prisma.inboxSignal.updateMany({
    where: {
      id: parsed.data.signalId,
      project: { userId: session.user.id },
    },
    data: { read: true },
  })
}

export async function markAllSignalsRead(projectId: string): Promise<void> {
  const session = await auth()
  if (!session?.user?.id) return

  await prisma.inboxSignal.updateMany({
    where: {
      projectId,
      project: { userId: session.user.id },
      read: false,
    },
    data: { read: true },
  })
}

// Public server action is ownership-scoped; scheduled jobs use the internal service.
export async function createSignal(params: {
  projectId: string
  type: SignalType
  priority: SignalPriority
  title: string
  body: string
  action?: string
  actionHref?: string
}): Promise<void> {
  const session = await auth()
  if (!session?.user?.id) return
  const parsed = z.object({ projectId: z.string().min(1), type: z.enum(SignalType), priority: z.enum(SignalPriority), title: z.string().min(1).max(300), body: z.string().max(4000), action: z.string().max(200).optional(), actionHref: z.string().max(200).regex(/^\/(?!\/)[a-zA-Z0-9/_-]*$/).optional() }).safeParse(params)
  if (!parsed.success) return
  const project = await prisma.project.findFirst({ where: { id: params.projectId, userId: session.user.id }, select: { id: true } })
  if (!project) return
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

"use server"

import { revalidatePath } from "next/cache"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { createMetricSchema, updateMetricSchema } from "@/lib/validations/metric"
import { FACT_FIELDS, isImported, recordedFields, legacyCalculationFilter, type FactValues } from "@/lib/services/analytics-facts"

function storageValues(values: FactValues) {
  const data: FactValues = {}
  for (const field of FACT_FIELDS) if (values[field] !== undefined) data[field] = values[field]
  return {
    ...data,
    spend: data.spend === null ? 0 : data.spend,
    revenue: data.revenue === null ? 0 : data.revenue,
    leads: data.leads === null ? 0 : data.leads,
    clicks: data.clicks === null ? 0 : data.clicks,
    impressions: data.impressions === null ? 0 : data.impressions,
  }
}

type ActionResult = { success: true } | { success: false; error: string }

async function ownedProject(projectId: string) {
  const session = await auth()
  if (!session?.user?.id) return null
  return prisma.project.findFirst({
    where: { id: projectId, userId: session.user.id },
  })
}

export async function createMetric(raw: unknown): Promise<ActionResult> {
  const parsed = createMetricSchema.safeParse(raw)
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Неверные данные" }
  }
  const { projectId, channel, date, ...values } = parsed.data

  const project = await ownedProject(projectId)
  if (!project) return { success: false, error: "Нет доступа" }

  try {
    // A create must never silently overwrite an existing historic or manual row.
    await prisma.metric.create({
      data: { projectId, channel, date: new Date(date), ...storageValues(values), knownFields: recordedFields(values), source: "MANUAL" },
    })
    revalidatePath("/analytics")
    return { success: true }
  } catch {
    return { success: false, error: "Не удалось сохранить. Если запись за этот день и канал уже существует, откройте её для проверки и редактирования." }
  }
}

export async function updateMetric(
  id: string,
  raw: unknown
): Promise<ActionResult> {
  const session = await auth()
  if (!session?.user?.id) return { success: false, error: "Не авторизован" }

  const parsed = updateMetricSchema.safeParse(raw)
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Неверные данные" }
  }

  const existing = await prisma.metric.findFirst({
    where: { id },
    include: { project: { select: { userId: true } } },
  })
  if (!existing || existing.project.userId !== session.user.id) {
    return { success: false, error: "Нет доступа" }
  }

  try {
    if (isImported(existing)) return { success: false, error: "Импортированные записи обновляются только интеграцией" }
    const { date, channel, ...values } = parsed.data
    // Do not automatically confirm any values in a legacy record.
    const knownFields = recordedFields(values, existing.source === "MANUAL" ? existing.knownFields : [])
    if (!knownFields.length) return { success: false, error: "Подтвердите хотя бы один фактический показатель" }
    await prisma.metric.update({
      where: { id },
      data: { ...storageValues(values), ...(channel ? { channel } : {}), ...(date ? { date: new Date(date) } : {}), source: "MANUAL", knownFields, counterId: null },
    })
    revalidatePath("/analytics")
    return { success: true }
  } catch {
    return { success: false, error: "Не удалось обновить метрику" }
  }
}

export async function deleteMetric(id: string): Promise<ActionResult> {
  const session = await auth()
  if (!session?.user?.id) return { success: false, error: "Не авторизован" }

  const existing = await prisma.metric.findFirst({
    where: { id },
    include: { project: { select: { userId: true } } },
  })
  if (!existing || existing.project.userId !== session.user.id) {
    return { success: false, error: "Нет доступа" }
  }

  try {
    if (isImported(existing)) return { success: false, error: "Импортированная запись управляется интеграцией" }
    await prisma.metric.delete({ where: { id } })
    revalidatePath("/analytics")
    return { success: true }
  } catch {
    return { success: false, error: "Не удалось удалить метрику" }
  }
}

export async function listAnalyticsRecords(projectId: string) {
  const session = await auth()
  if (!session?.user?.id) return []

  const project = await ownedProject(projectId)
  if (!project) return []

  return prisma.metric.findMany({
    where: { projectId },
    orderBy: { date: "asc" },
  })
}

/** Compatibility for downstream reports using the old non-null summary contract.
 * Partial records are visible in analytics, but must not be interpreted as all-zero fields here.
 */
export async function listMetrics(projectId: string) {
  const project = await ownedProject(projectId)
  if (!project) return []
  return prisma.metric.findMany({
    where: { projectId, source: legacyCalculationFilter.source, knownFields: { hasEvery: [...legacyCalculationFilter.knownFields.hasEvery] } },
    orderBy: { date: "asc" },
  })
}

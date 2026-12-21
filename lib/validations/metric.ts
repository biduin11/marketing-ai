import { z } from "zod"
import { FACT_FIELDS, isMetrikaChannel } from "@/lib/services/analytics-facts"

const count = z.number().int().min(0).max(2147483647).nullable().optional()
const amount = z.number().finite().min(0).nullable().optional()
const metricSchema = z.object({
  projectId: z.string().cuid(),
  channel: z.string().trim().min(1).max(100).refine(channel => !isMetrikaChannel(channel), "Название зарезервировано для интеграции Метрики"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Формат: YYYY-MM-DD"),
  spend: amount,
  revenue: amount,
  leads: count,
  clicks: count,
  impressions: count,
  visits: count,
  sales: count,
  newCustomers: count,
  grossProfit: z.number().finite().nullable().optional(),
})
export const createMetricSchema = metricSchema.refine(data => FACT_FIELDS.some(key => data[key] != null), "Заполните хотя бы один показатель")
export const updateMetricSchema = metricSchema.omit({ projectId: true }).partial()

export type CreateMetricInput = z.infer<typeof createMetricSchema>
export type UpdateMetricInput = z.infer<typeof updateMetricSchema>

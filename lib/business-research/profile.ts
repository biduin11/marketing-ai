import { z } from "zod"

const text = z.string().trim().min(1).max(1200)
const short = z.string().trim().min(1).max(200)
const amount = z.number().int().min(0).max(2_147_483_647)
const percent = z.number().int().min(0).max(100)

export function publicLink(value: string) {
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase().replace(/\.$/, "")
    if (url.protocol !== "https:" || url.port || url.username || url.password ||
        !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) ||
        !/[a-z]/.test(host.split(".").at(-1) ?? "") ||
        /\.(localhost|local|internal|test|invalid)$/.test(host)) return null
    url.hash = ""
    return url.href
  } catch {
    return null
  }
}

const link = z.string().max(500).refine((value) => publicLink(value) !== null)
export const socialKeys = ["instagram", "vk", "telegram", "youtube", "tiktok", "otherSocials", "yandexMaps", "twogis"] as const

export const inputSchema = z.strictObject({
  name: short.max(100),
  region: short,
  activity: short,
  goal: z.string().trim().min(1).max(1000),
  website: link.or(z.literal("")),
  links: z.array(link).max(6),
})

export const fieldSchemas = {
  name: short.max(100),
  niche: short,
  regions: z.array(short).min(1).max(8),
  products: z.array(short).min(1).max(15),
  productsDetailed: z.array(z.strictObject({
    name: short, margin: percent.nullable(), salesShare: percent.nullable(), stage: short.nullable(),
  })).min(1).max(12),
  avgCheck: amount,
  dealCycle: short,
  brandTone: short,
  brandWords: text,
  clientType: z.enum(["Только B2C", "Только B2B", "И B2B и B2C"]),
  audienceSegments: text,
  clientValues: text,
  objections: text,
  clientLanguage: text,
  currentChannels: text,
  budget: amount,
  goals: text,
  marketingGoal: z.enum([
    "Заявки / лиды", "Узнаваемость бренда", "Повторные продажи / LTV",
    "Выход на новый рынок", "Запуск нового продукта",
  ]),
  website: link,
  ...Object.fromEntries(socialKeys.map((key) => [key, link])) as Record<typeof socialKeys[number], typeof link>,
  proofFacts: text,
  margin: percent,
  conversionRate: percent,
  currentCpl: amount,
  leadsPerMonth: amount,
  salesPerMonth: amount,
  competitorsDetailed: z.array(z.strictObject({
    name: short, description: text.nullable(), site: link.nullable(),
    vk: link.nullable(), telegram: link.nullable(), instagram: link.nullable(),
    youtube: link.nullable(), tiktok: link.nullable(), yandexMaps: link.nullable(), twogis: link.nullable(),
  })).min(1).max(10),
}
export type FieldKey = keyof typeof fieldSchemas
export type ResearchInput = z.infer<typeof inputSchema>
export const fieldKeys = Object.keys(fieldSchemas) as FieldKey[]
export const fieldKeySchema = z.enum(fieldKeys)
export const schemaVersion = 1

const evidence = z.strictObject({
  status: z.enum(["FACT", "HYPOTHESIS", "RECOMMENDATION", "UNKNOWN"]),
  confidence: z.number().min(0).max(1),
  sourceIds: z.array(z.string().max(30)).max(4),
})

const generatedFields = z.strictObject(Object.fromEntries(
  fieldKeys.map((key) => [key, evidence.extend({ value: fieldSchemas[key].nullable() })]),
) as unknown as Record<FieldKey, z.ZodType<z.infer<typeof evidence> & { value: unknown }>>)

export const questionSchema = z.strictObject({
  key: fieldKeySchema,
  text: z.string().trim().min(1).max(180),
  options: z.array(z.string().trim().min(1).max(100)).max(4),
})
export type Question = z.infer<typeof questionSchema>

export const generatedSchema = z.strictObject({
  fields: generatedFields,
  questions: z.array(questionSchema).max(5),
})

export const sourceSchema = z.strictObject({
  id: z.string().max(30),
  title: z.string().max(240),
  url: link,
  excerpt: z.string().max(700),
  kind: z.enum(["company", "market"]),
  retrievedAt: z.string(),
})
export type Source = z.infer<typeof sourceSchema>
type FieldMetadata = z.infer<typeof evidence> & {
  confirmation: "pending" | "confirmed" | "unknown"
  updatedAt: string
}
type ItemField = FieldMetadata & { value: unknown }
export type Field = ItemField & {
  items?: { id: string; fields: Record<string, ItemField> }[]
}
export type Profile = Record<FieldKey, Field>

export const privateFields = new Set<FieldKey>([
  "avgCheck", "budget", "margin", "conversionRate", "currentCpl", "leadsPerMonth", "salesPerMonth", "proofFacts",
])

const marketFields = new Set<FieldKey>(["competitorsDetailed", "clientValues", "objections", "audienceSegments"])

export function unknownField(now: string): Field {
  return { value: null, status: "UNKNOWN", confidence: 0, sourceIds: [], confirmation: "pending", updatedAt: now }
}

export function withItemMetadata(key: FieldKey, field: Field, previous?: Field): Field {
  if ((key !== "productsDetailed" && key !== "competitorsDetailed") || !Array.isArray(field.value)) return field
  const { status, confidence, sourceIds, confirmation, updatedAt } = field
  const meta = { status, confidence, sourceIds, confirmation, updatedAt }
  const rows = field.value as Record<string, unknown>[]
  const used = new Set<string>()
  const items = rows.map((row) => {
    const name = String(row.name).trim().toLowerCase()
    const old = previous?.items?.find((item) =>
      !used.has(item.id) && String(item.fields.name?.value).trim().toLowerCase() === name)
    // Keep an existing row ID when its name survives another edit or research run.
    let id = old?.id ?? name
    for (let suffix = 2; used.has(id) || (!old && previous?.items?.some((item) => item.id === id)); suffix++) {
      id = `${name}-${suffix}`
    }
    used.add(id)
    return {
      id,
      fields: Object.fromEntries(Object.entries(row).map(([fieldKey, item]) =>
        [fieldKey, item == null ? unknownField(meta.updatedAt) : { ...meta, value: item }],
      )),
    }
  })
  return { ...field, items }
}

export function suppliedFields(input: ResearchInput, now: string): Partial<Profile> {
  const values: Partial<Record<FieldKey, unknown>> = {
    name: input.name, niche: input.activity, regions: [input.region], goals: input.goal,
  }
  if (input.website) values.website = input.website
  for (const raw of input.links) {
    const url = new URL(raw)
    const host = url.hostname.replace(/^www\./, "")
    const key = host === "vk.com" ? "vk"
      : ["t.me", "telegram.me"].includes(host) ? "telegram"
      : ["youtube.com", "youtu.be"].includes(host) ? "youtube"
      : host === "instagram.com" ? "instagram"
      : host === "tiktok.com" ? "tiktok"
      : ["yandex.ru", "yandex.com"].includes(host) && url.pathname.startsWith("/maps") ? "yandexMaps"
      : host === "2gis.ru" ? "twogis" : "otherSocials"
    values[key] ??= raw
  }
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, {
    value, status: "FACT", confidence: 1, sourceIds: ["user"], confirmation: "confirmed", updatedAt: now,
  }]))
}

export function completeProfile(
  result: z.infer<typeof generatedSchema>, input: ResearchInput, sources: Source[],
  existing: Partial<Profile> = {}, now = new Date().toISOString(),
) {
  const available = new Map(sources.map((source) => [source.id, source.kind]))
  const supplied = suppliedFields(input, now)
  const fields = {} as Profile
  for (const key of fieldKeys) {
    const previous = existing[key]
    const proposed = result.fields[key]
    const sourceIds = [...new Set(proposed.sourceIds.filter((id) => {
      const kind = available.get(id)
      return kind === "company" || (kind === "market" && marketFields.has(key))
    }))]
    const preserve = previous?.confirmation === "confirmed" || previous?.confirmation === "unknown"
    if (preserve) fields[key] = previous
    else if (supplied[key]) fields[key] = supplied[key]
    else if (privateFields.has(key) || proposed.value === null || proposed.status === "UNKNOWN" ||
      (proposed.status === "FACT" && (!sourceIds.length ||
        (marketFields.has(key) && key !== "competitorsDetailed" && !sourceIds.some((id) => available.get(id) === "company"))))) {
      fields[key] = unknownField(now)
    } else {
      const value = key === "productsDetailed"
        ? (proposed.value as z.infer<typeof fieldSchemas.productsDetailed>).map((product) => ({
          ...product, margin: null, salesShare: null, stage: null,
        }))
        : proposed.value
      fields[key] = withItemMetadata(key, { ...proposed, value, sourceIds, confirmation: "pending", updatedAt: now }, previous)
    }
  }

  return { fields, questions: openQuestions([...result.questions, ...criticalQuestions], fields) }
}

const criticalQuestions: Question[] = [
  { key: "products", text: "Какие продукты или услуги вы продаёте в первую очередь?", options: [] },
  { key: "clientType", text: "Кто чаще всего покупает у вас?", options: ["Только B2C", "Только B2B", "И B2B и B2C"] },
  { key: "marketingGoal", text: "Какую задачу маркетинга нужно решить первой?", options: ["Заявки / лиды", "Узнаваемость бренда", "Повторные продажи / LTV", "Выход на новый рынок"] },
  { key: "avgCheck", text: "Какой у вас средний чек в рублях?", options: [] },
  { key: "currentChannels", text: "Откуда сейчас приходят клиенты?", options: [] },
]
const criticalKeys = new Set(criticalQuestions.map(({ key }) => key))

export function openQuestions(questions: Question[], fields: Profile) {
  const seen = new Set<FieldKey>()
  return questions.filter(({ key }) => {
    if (!criticalKeys.has(key) || seen.has(key) || fields[key].value !== null || fields[key].confirmation !== "pending") return false
    seen.add(key)
    return true
  }).slice(0, 5)
}

export function profilePatch(fields: Profile, currentSocials: Record<string, string>) {
  const values: Record<string, unknown> = Object.fromEntries(fieldKeys.flatMap((key) => {
    const field = fields[key]
    if (field.confirmation !== "confirmed" || field.sourceIds.includes("project")) return []
    const parsed = fieldSchemas[key].safeParse(field.value)
    return parsed.success ? [[key, parsed.data]] : []
  }))
  const socials = { ...currentSocials }
  let changedSocials = false
  for (const key of socialKeys) {
    if (!(key in values)) continue
    socials[key] = values[key] as string
    delete values[key]
    changedSocials = true
  }
  if (changedSocials) {
    values.socials = socials
    values.socialLinks = JSON.stringify(socials)
  }
  if ("niche" in values) values.industry = values.niche
  if ("competitorsDetailed" in values) {
    values.competitors = (values.competitorsDetailed as { name: string }[]).map(({ name }) => name)
  }
  return values
}

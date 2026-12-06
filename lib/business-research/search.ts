import { createHash } from "node:crypto"
import { z } from "zod"
import { publicLink, type ResearchInput, type Source } from "./profile"

export interface SearchHit {
  title: string
  url: string
  excerpt: string
}
export interface SearchProvider {
  id: string
  search(query: string, region: string): Promise<SearchHit[]>
}

const endpoint = "https://searchapi.api.cloud.yandex.net/v2/web/search"
const hitSchema = z.strictObject({
  title: z.string().max(240),
  url: z.string().max(500),
  excerpt: z.string().max(700),
})
export const hitsSchema = z.array(hitSchema).max(5)
const maxResponse = 512 * 1024

async function boundedBody(response: Response) {
  const reader = response.body?.getReader()
  if (!reader) throw new Error("Missing search response")
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return Buffer.concat(chunks).toString("utf8")
      size += value.byteLength
      if (size > maxResponse) {
        await reader.cancel()
        throw new Error("Search response too large")
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
}

function plain(xml: string) {
  return xml.replace(/<[^>]*>/g, " ").replace(/&(amp|quot|apos|lt|gt|#\d+|#x[0-9a-f]+);/gi, (_, entity: string) => {
    const named: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" }
    if (!entity.startsWith("#")) return named[entity] ?? ""
    const code = entity.startsWith("#x") ? parseInt(entity.slice(2), 16) : Number(entity.slice(1))
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ""
  }).replace(/\s+/g, " ").trim()
}

export function parseYandexXml(xml: string): SearchHit[] {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error("Unsupported search XML")
  const error = xml.match(/<error\b[^>]*\bcode="([^"]+)"/i)
  if (error?.[1] === "15") return []
  if (error || /<error\b/i.test(xml) || !/<yandexsearch\b/i.test(xml)) throw new Error("Invalid search XML")

  const hits: SearchHit[] = []
  for (const match of xml.matchAll(/<doc\b[^>]*>([\s\S]*?)<\/doc>/gi)) {
    const doc = match[1]
    const raw = plain(doc.match(/<url>([^<]*)<\/url>/i)?.[1] ?? "")
    const url = raw.length <= 500 ? publicLink(raw) : null
    if (!url || url.length > 500) continue
    const title = plain(doc.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "").slice(0, 240)
    const excerpt = plain(doc.match(/<passages>([\s\S]*?)<\/passages>/i)?.[1] ?? "").slice(0, 700)
    if (title || excerpt) hits.push({ title, url, excerpt })
    if (hits.length >= 5) break
  }
  return hits
}

export class YandexSearchProvider implements SearchProvider {
  readonly id = "yandex-search-v2"

  constructor(private readonly apiKey: string, private readonly folderId: string) {}

  async search(query: string): Promise<SearchHit[]> {
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
      headers: { "Content-Type": "application/json", Authorization: `Api-Key ${this.apiKey}` },
      body: JSON.stringify({
        folderId: this.folderId,
        query: { searchType: "SEARCH_TYPE_RU", queryText: query },
        groupSpec: { groupsOnPage: "5", docsInGroup: "1" },
        maxPassages: "2",
        responseFormat: "FORMAT_XML",
        l10n: "LOCALIZATION_RU",
      }),
    })
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error(`Search API HTTP ${response.status}`)
    }
    const { rawData } = z.object({ rawData: z.string().min(1).max(maxResponse) }).parse(
      JSON.parse(await boundedBody(response)),
    )
    return parseYandexXml(Buffer.from(rawData, "base64").toString("utf8"))
  }
}

export function searchQueries(input: ResearchInput) {
  const clean = (value: string) => value.replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim()
  const name = clean(input.name)
  const region = clean(input.region)
  const activity = clean(input.activity)
  return [`"${name}" ${region} ${activity}`, `"${name}" ${region} отзывы услуги`, `${activity} ${region} конкуренты предложения рынок`]
    .map((query) => query.slice(0, 400))
}

function tokens(text: string): string[] {
  return text.toLowerCase().replace(/ё/g, "е").match(/[\p{L}\p{N}]+/gu) ?? []
}

function canonical(value: string) {
  const url = new URL(value)
  const host = url.hostname.replace(/^www\./, "")
  const path = url.pathname.replace(/\/$/, "")
  return { host, path, key: host + path }
}

export function selectEvidence(input: ResearchInput, company: SearchHit[], market: SearchHit[]) {
  const given = [input.website, ...input.links].filter(Boolean).map(canonical)
  const name = tokens(input.name).filter((word) => word.length >= 2).join(" ")
  const region = tokens(input.region).filter((word) => word.length > 2)
  const activity = tokens(input.activity).filter((word) => word.length > 3)
  const anchored = company.filter((hit) => {
    const url = canonical(hit.url)
    return given.some((anchor) => anchor.host === url.host && (anchor.path === "" ||
      url.path === anchor.path || url.path.startsWith(anchor.path + "/")))
  })
  const candidates = company.filter((hit) => {
    const body = tokens(hit.title + " " + hit.excerpt)
    return !!name && ` ${body.join(" ")} `.includes(` ${name} `) &&
      region.some((word) => body.includes(word)) &&
      activity.some((word) => body.some((term) => term.startsWith(word.slice(0, 5))))
  })
  const sites = new Map(candidates.map((hit) => {
    const { host, key } = canonical(hit.url)
    const directory = ["yandex.ru", "yandex.com", "2gis.ru", "vk.com", "t.me", "instagram.com"].includes(host)
    return [directory ? key : host, hit]
  }))
  // With multiple plausible sites, every candidate stays outside the company evidence.
  const selected = anchored.length ? anchored : (given.length === 0 && sites.size === 1 ? candidates : [])
  const found = new Set<string>()
  const now = new Date().toISOString()
  const sources: Source[] = []
  for (const [kind, hits] of [["company", selected], ["market", market]] as const) {
    for (const hit of hits.slice(0, 5)) {
      const { key } = canonical(hit.url)
      if (found.has(key)) continue
      found.add(key)
      const id = "s" + createHash("sha256").update(JSON.stringify([kind, hit.url, hit.excerpt])).digest("hex").slice(0, 24)
      sources.push({ ...hit, id, kind, retrievedAt: now })
    }
  }
  return {
    sources,
    candidates: selected.length === 0 ? [...sites.values()].slice(0, 5) : [],
    ambiguous: selected.length === 0 && sites.size > 1,
  }
}

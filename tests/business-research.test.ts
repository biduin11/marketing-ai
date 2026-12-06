import { describe, expect, it, vi } from "vitest"
import { z } from "zod"
import {
  completeProfile, fieldKeys, generatedSchema, profilePatch, publicLink, type ResearchInput, type Source,
} from "../lib/business-research/profile"
import { parseYandexXml, searchQueries, selectEvidence, YandexSearchProvider } from "../lib/business-research/search"

const input: ResearchInput = {
  name: "Парус", region: "Казань", activity: "Стоматология", goal: "Больше заявок", website: "", links: [],
}
const unknown = { value: null, status: "UNKNOWN", confidence: 0, sourceIds: [] }
const raw = () => ({
  fields: Object.fromEntries(fieldKeys.map((key) => [key, { ...unknown }])),
  questions: [],
})
const fact = (value: unknown, sourceIds = ["s1"]) => ({ value, status: "FACT", confidence: 0.9, sourceIds })
const source: Source = {
  id: "s1", kind: "company", title: "Стоматология Парус", excerpt: "Лечение кариеса",
  url: "https://parus.example.ru/", retrievedAt: "2026-12-01",
}

describe("business research profile", () => {
  it("rejects malformed, missing and additional fields", () => {
    const candidate = raw()
    const incomplete = { ...candidate.fields }
    delete incomplete.name
    expect(generatedSchema.safeParse({ ...candidate, fields: incomplete }).success).toBe(false)
    expect(generatedSchema.safeParse({ ...candidate, fields: { ...candidate.fields, madeUp: unknown } }).success).toBe(false)
    expect(generatedSchema.safeParse({ ...candidate, fields: { ...candidate.fields, avgCheck: fact("cheap") } }).success).toBe(false)
  })

  it("exports the strict questionnaire contract as tool input schema", () => {
    const schema = z.toJSONSchema(generatedSchema, { target: "draft-7" })
    expect(schema.additionalProperties).toBe(false)
    expect(schema.properties?.fields).toMatchObject({ required: fieldKeys })
  })

  it("uses the supplied company and drops unsupported facts and financial assertions", () => {
    const data = raw()
    const result = completeProfile(generatedSchema.parse({ ...data, fields: {
      ...data.fields, products: fact(["Лечение кариеса"]), budget: fact(100000),
      productsDetailed: fact([{ name: "Лечение кариеса", margin: 70, stage: null, salesShare: 80 }]),
      name: fact("Другая компания"), brandWords: fact("Доверие", ["invented"]),
    } }), input, [source])
    expect(result.fields.name.value).toBe(input.name)
    expect(result.fields.products.value).toEqual(["Лечение кариеса"])
    expect(result.fields.productsDetailed.value).toEqual([
      { name: "Лечение кариеса", margin: null, stage: null, salesShare: null },
    ])
    expect(result.fields.budget.value).toBeNull()
    expect(result.fields.brandWords.value).toBeNull()
    expect(result.questions.length).toBeLessThanOrEqual(5)
    expect(result.questions.some((item) => item.key === "products")).toBe(false)
  })

  it("keeps approved edits and applies only confirmed fields with compatible legacy representations", () => {
    const fields = completeProfile(generatedSchema.parse(raw()), { ...input, links: ["https://vk.com/parus"] }, []).fields
    fields.niche = { ...fields.niche, value: "Стоматология и ортодонтия" }
    fields.margin = { ...fields.margin, value: 30, confirmation: "pending" }
    fields.competitorsDetailed = { ...fields.name, value: [{
      name: "Волна", description: null, site: null, instagram: null, vk: null, telegram: null,
      youtube: null, tiktok: null, yandexMaps: null, twogis: null,
    }] }
    const refreshed = completeProfile(generatedSchema.parse(raw()), input, [], fields).fields
    const patch = profilePatch(refreshed, { telegram: "https://t.me/keep" })
    expect(patch).toMatchObject({
      name: input.name, niche: "Стоматология и ортодонтия", industry: "Стоматология и ортодонтия", competitors: ["Волна"],
      socials: { vk: "https://vk.com/parus", telegram: "https://t.me/keep" },
    })
    expect(patch).not.toHaveProperty("margin")
    expect(JSON.parse(String(patch.socialLinks))).toEqual(patch.socials)
  })

  it("keeps unanswered private metrics unknown when the search yields no company sources", () => {
    const result = completeProfile(generatedSchema.parse(raw()), input, [])
    expect(result.fields.budget.value).toBeNull()
    expect(result.fields.name.confirmation).toBe("confirmed")
    expect(result.questions.map(({ key }) => key)).toContain("avgCheck")
  })
})

describe("business research search", () => {
  const identity = [
    { title: "Парус Казань", url: "https://one.ru/", excerpt: "Стоматология Казань" },
    { title: "Парус Казань", url: "https://two.ru/", excerpt: "Стоматология Казань" },
    { title: "Парус Самара", url: "https://three.ru/", excerpt: "Стоматология Самара" },
  ]

  it("requires disambiguation before assigning evidence to an identically named company", () => {
    const result = selectEvidence(input, identity, [])
    expect(result.ambiguous).toBe(true)
    expect(result.sources).toEqual([])
    expect(result.candidates.map((candidate) => candidate.url)).toEqual(["https://one.ru/", "https://two.ru/"])
    expect(selectEvidence({ ...input, website: "https://two.ru/" }, identity, []).sources.map(({ url }) => url))
      .toEqual(["https://two.ru/"])
  })

  it("treats unrelated names, sectors and regions as no match", () => {
    expect(selectEvidence(input, [identity[2]], []).sources).toEqual([])
  })

  it("rejects local or credential-bearing URLs and XML with external entities", () => {
    for (const url of ["https://127.0.0.1", "https://[::1]", "https://host.internal", "https://user@one.ru", "file:///etc/passwd"]) {
      expect(publicLink(url)).toBeNull()
    }
    expect(() => parseYandexXml('<!DOCTYPE x [<!ENTITY x SYSTEM "file:///etc/passwd">]>')).toThrow()
    expect(parseYandexXml('<yandexsearch><error code="15">Нет результатов</error></yandexsearch>')).toEqual([])
  })

  it("calls only the fixed Yandex endpoint with redirects disabled and parses bounded public evidence", async () => {
    const xml = "<yandexsearch><doc><url>https://one.ru</url><title>Парус &amp; партнёры</title><passages><passage>Казань</passage></passages></doc></yandexsearch>"
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ rawData: Buffer.from(xml).toString("base64") })))
    vi.stubGlobal("fetch", fetchMock)
    try {
      const result = await new YandexSearchProvider("test-key", "test-folder").search(searchQueries(input)[0])
      expect(result).toEqual([{ url: "https://one.ru/", title: "Парус & партнёры", excerpt: "Казань" }])
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(fetchMock).toHaveBeenCalledWith(
        "https://searchapi.api.cloud.yandex.net/v2/web/search",
        expect.objectContaining({ method: "POST", redirect: "error", signal: expect.any(AbortSignal) }),
      )
    } finally { vi.unstubAllGlobals() }
  })

  it("reports provider failure to its caller without retries or source requests", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("denied", { status: 503 }))
    vi.stubGlobal("fetch", fetchMock)
    try {
      await expect(new YandexSearchProvider("test-key", "test-folder").search("Парус")).rejects.toThrow("HTTP 503")
      expect(fetchMock).toHaveBeenCalledTimes(1)
    } finally { vi.unstubAllGlobals() }
  })
})

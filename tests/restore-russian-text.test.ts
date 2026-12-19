import { describe, expect, it, vi } from "vitest"
import { restoreRussianJson, restoreRussianText } from "../lib/ai/restore-russian-text"
import { getLatestArtifact } from "../lib/services/artifacts"

const findFirst = vi.hoisted(() => vi.fn())
vi.mock("@/lib/prisma", () => ({ prisma: { aiArtifact: { findFirst } } }))

function misreadAsLatin1(text: string) {
  return Buffer.from(text, "utf8").toString("latin1")
}

describe("restoring Russian provider output", () => {
  it("recovers nested priorities and punctuation from the stored Latin-1 form", () => {
    const action = "За 3–5 дней сверить 16 973 лида с CRM, не тратя ₽. 🔎"
    const payload = { priorities: [{ action: misreadAsLatin1(action), reason: "Проверка", order: 1 }] }
    expect(restoreRussianJson(payload)).toEqual({ priorities: [{ action, reason: "Проверка", order: 1 }] })
  })

  it("preserves already valid text around an affected fragment", () => {
    const text = `⚠️ Риск: ${misreadAsLatin1("заявки из CRM")} / Café`
    expect(restoreRussianText(text)).toBe("⚠️ Риск: заявки из CRM / Café")
    expect(restoreRussianText("⚠️ Риск: заявки из CRM / Café")).toBe("⚠️ Риск: заявки из CRM / Café")
  })

  it("recovers Cyrillic even when it contains no Latin-1 control characters", () => {
    expect(restoreRussianText(misreadAsLatin1("да"))).toBe("да")
  })

  it("restores the title of a stored calendar item on the dashboard read path", async () => {
    const title = "Как вы заметили недостающую позицию до поставки?"
    findFirst.mockResolvedValueOnce({ payload: { calendar: [{ day: 19, title: misreadAsLatin1(title) }] } })

    await expect(getLatestArtifact("project", "CONTENT_PLAN")).resolves.toMatchObject({
      payload: { calendar: [{ day: 19, title }] },
    })
  })
})

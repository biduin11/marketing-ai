import type { Prisma } from "@prisma/client"

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
const corruptedCyrillic = /[\xD0\xD1][\x80-\x9F]|(?:[\xD0\xD1][\x80-\xBF]){2}/u
const utf8Bytes = /[\xC2-\xDF][\x80-\xBF]|[\xE0-\xEF][\x80-\xBF]{2}|[\xF0-\xF4][\x80-\xBF]{3}/gu

/** Recover UTF-8 bytes that the provider returned as Latin-1 characters. */
export function restoreRussianText(text: string): string {
  if (!corruptedCyrillic.test(text)) return text

  return text.replace(utf8Bytes, (sequence) => {
    const bytes = Uint8Array.from(sequence, (byte) => byte.charCodeAt(0))
    try {
      return decoder.decode(bytes)
    } catch {
      return sequence
    }
  })
}

export function restoreRussianJson(value: Prisma.JsonValue): Prisma.JsonValue
export function restoreRussianJson(value: unknown): unknown
export function restoreRussianJson(value: unknown): unknown {
  if (typeof value === "string") return restoreRussianText(value)
  if (Array.isArray(value)) return value.map(restoreRussianJson)
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, data]) => [key, restoreRussianJson(data)]))
  }
  return value
}

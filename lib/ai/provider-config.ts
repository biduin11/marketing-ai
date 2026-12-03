import type { AIProvider } from "./models"

const KEY_NAMES: Record<AIProvider, string> = {
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
  gemini: "GEMINI_API_KEY",
  claudehub: "CLAUDEHUB_API_KEY",
}

export function isProviderConfigured(provider: AIProvider): boolean {
  return Boolean(process.env[KEY_NAMES[provider]]?.trim())
}

export const AI_NOT_CONFIGURED = "AI временно недоступен: провайдер не настроен. Лимит генераций не списан."

export function requireProvider(provider: AIProvider): void {
  if (!isProviderConfigured(provider)) throw new Error(AI_NOT_CONFIGURED)
}

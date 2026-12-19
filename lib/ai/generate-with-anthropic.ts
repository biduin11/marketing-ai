import { captureProviderUsage } from "@/lib/ai/usage-context"
import { z } from "zod"
import type Anthropic from "@anthropic-ai/sdk"
import { getAnthropicClient } from "@/lib/ai/client"
import { MissingStructuredOutputError } from "@/lib/ai/errors"

function schemaValidationError(error: z.ZodError): Error {
  const issue = error.issues[0]
  const path = issue?.path.join(".") || "(root)"
  return new Error(
    `AI-ответ не прошёл валидацию схемы: ${issue?.message ?? "неизвестная ошибка"} (поле: ${path})`
  )
}

interface GenerateStructuredWithAnthropicArgs<T extends z.ZodType> {
  system: string
  user: string
  schema: T
  model: string
  maxTokens?: number
  timeoutMs?: number
  /** Overrides the router.cheap client — e.g. the ClaudeHub client in generate-with-claudehub.ts. */
  client?: Anthropic
}

const SAVE_TOOL_NAME = "save_result"
const SAVE_TOOL_DESCRIPTION = "Сохранить структурированный результат анализа"

// Leave time for the router to try the fallback provider within the function limit.
const REQUEST_TIMEOUT_MS = 90_000

export async function generateStructuredWithAnthropic<T extends z.ZodType>({
  system,
  user,
  schema,
  model,
  maxTokens = 16000,
  timeoutMs = REQUEST_TIMEOUT_MS,
  client,
}: GenerateStructuredWithAnthropicArgs<T>): Promise<{ data: z.infer<T>; model: string }> {
  const inputSchema = z.toJSONSchema(schema, {
    target: "draft-7",
  }) as Record<string, unknown>
  delete inputSchema.$schema

  const saveToolDef = {
    name: SAVE_TOOL_NAME,
    description: SAVE_TOOL_DESCRIPTION,
    input_schema: inputSchema as never,
  }

  const signal = AbortSignal.timeout(timeoutMs)
  const response = await (client ?? getAnthropicClient()).messages.create(
    {
      model,
      max_tokens: maxTokens,
      system,
      tools: [saveToolDef],
      tool_choice: { type: "tool", name: SAVE_TOOL_NAME },
      messages: [{ role: "user", content: user }],
    },
    { timeout: timeoutMs, signal, maxRetries: 0 }
  ).catch((error: unknown) => {
    if (signal.aborted) throw new Error("Anthropic request timed out", { cause: error })
    throw error
  })

  captureProviderUsage(response.model ?? model, response.usage?.input_tokens, response.usage?.output_tokens, (response.usage?.cache_creation_input_tokens ?? 0) + (response.usage?.cache_read_input_tokens ?? 0))
  const toolUse = response.content.find((block) => block.type === "tool_use" && block.name === SAVE_TOOL_NAME)
  if (!toolUse || toolUse.type !== "tool_use") {
    throw new MissingStructuredOutputError()
  }

  const parsed = schema.safeParse(toolUse.input)
  if (!parsed.success) {
    throw schemaValidationError(parsed.error)
  }

  return { data: parsed.data, model }
}

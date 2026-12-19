"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import { MessageSquareText, Send, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { sendProjectChatMessage, type ChatMessage } from "@/lib/actions/chat"

const WELCOME = "Задайте вопрос о проекте. Например, какие каналы принесли больше всего заявок за месяц?"

export function AiChatPanel({ activeProjectId }: { activeProjectId: string }) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)


  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "nearest" })
  }, [messages, open])

  const send = useCallback(async () => {
    const text = input.trim()
    if (!text || loading) return

    const userMsg: ChatMessage = { role: "user", content: text }
    setMessages((prev) => [...prev, userMsg])
    setInput("")
    setLoading(true)

    try {
      const result = await sendProjectChatMessage({
        projectId: activeProjectId,
        message: text,
        history: messages.slice(-10),
      })

      if (result.success) {
        setMessages((prev) => [...prev, { role: "assistant", content: result.reply }])
      } else {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: `Ошибка: ${result.error}` },
        ])
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Не удалось получить ответ. Попробуйте ещё раз." },
      ])
    } finally {
      setLoading(false)
    }
  }, [input, loading, activeProjectId, messages])

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send()
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger aria-label="Чат по проекту" className="flex size-11 items-center justify-center gap-2 rounded-md text-sm hover:bg-muted sm:w-auto sm:px-3">
        <MessageSquareText className="size-4" />
        <span className="hidden sm:inline">Чат</span>
      </DialogTrigger>
      <DialogContent className="flex h-[min(36rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-md" initialFocus={inputRef}>
          <div className="flex min-h-14 shrink-0 items-center justify-between border-b pl-4 pr-14">
            <DialogTitle>Чат по проекту</DialogTitle>
            {messages.length > 0 && (
              <button disabled={loading} onClick={() => setMessages([])} className="min-h-11 text-xs text-muted-foreground hover:underline">
                Очистить
              </button>
            )}
          </div>
          <div role="log" aria-label="Сообщения" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
            <p className="text-sm leading-relaxed text-muted-foreground">{WELCOME}</p>
            {messages.map((m, i) => (
              <div
                key={i}
                className={cn(
                  "flex gap-2",
                  m.role === "user" ? "justify-end" : "justify-start"
                )}
              >
                <div
                  className={cn(
                    "rounded-2xl px-3 py-2 text-sm max-w-[85%] whitespace-pre-wrap",
                    m.role === "user"
                      ? "bg-foreground text-background rounded-tr-sm"
                      : "bg-muted text-foreground rounded-tl-sm"
                  )}
                >
                  {m.content}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex gap-2">
                <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm bg-muted px-3 py-2">
                  <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Готовим ответ…</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="border-t border-border p-3">
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                aria-label="Вопрос о проекте"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Задайте вопрос о проекте..."
                rows={1}
                className="flex-1 resize-none rounded-xl border border-border bg-muted px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-foreground max-h-24"
                style={{ minHeight: "38px" }}
                readOnly={loading}
              />
              <button
                aria-label="Отправить сообщение"
                onClick={() => void send()}
                disabled={loading || !input.trim()}
                className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-foreground text-background disabled:opacity-40 hover:bg-foreground transition-colors"
              >
                <Send className="size-3.5" />
              </button>
            </div>
            <p className="mt-1.5 hidden sm:block text-xs text-muted-foreground">Enter — отправить, Shift+Enter — новая строка</p>
          </div>
      </DialogContent>
    </Dialog>
  )
}

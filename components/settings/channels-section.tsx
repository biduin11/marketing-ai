"use client"

import { useState, useTransition } from "react"
import { X, Plus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { addChannel, deleteChannel } from "@/lib/actions/channels"
import type { ChannelItem } from "@/lib/actions/channels"
import { cn } from "@/lib/utils"

interface ChannelsSectionProps {
  projectId: string
  initialChannels: ChannelItem[]
}

export function ChannelsSection({ projectId, initialChannels }: ChannelsSectionProps) {
  const [channels, setChannels] = useState<ChannelItem[]>(initialChannels)
  const [newName, setNewName] = useState("")
  const [pending, startTransition] = useTransition()

  function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    const name = newName.trim()
    if (pending || !name) return
    startTransition(async () => {
      const result = await addChannel({ projectId, name })
      if (!result.success) {
        toast.error(result.error)
        return
      }
      setChannels((prev) => [...prev, result.data])
      setNewName("")
    })
  }

  function handleDelete(item: ChannelItem) {
    if (item.isDefault) return
    startTransition(async () => {
      const result = await deleteChannel(item.id)
      if (!result.success) {
        toast.error(result.error)
        return
      }
      setChannels((prev) => prev.filter((c) => c.id !== item.id))
    })
  }

  return (
    <div id="channels" className="scroll-mt-6 rounded-2xl border border-border bg-card p-6 shadow-sm">
      <h3 className="mb-1 text-sm font-semibold text-foreground">Каналы продвижения</h3>
      <p className="mb-4 text-sm text-muted-foreground">
        Каналы доступны при вводе метрик. Удалять можно только добавленные вами.
      </p>

      <div className="mb-4 flex flex-wrap gap-2">
        {channels.map((ch) => (
          <span
            key={ch.id}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium",
              ch.isDefault
                ? "border-border bg-muted text-muted-foreground"
                : "border-border bg-foreground/5 text-foreground"
            )}
          >
            {ch.name}
            {!ch.isDefault && (
              <button
                type="button"
                onClick={() => handleDelete(ch)}
                disabled={pending}
                className="grid size-9 place-items-center rounded transition-colors hover:bg-black/10"
                aria-label={`Удалить ${ch.name}`}
              >
                <X className="size-3" />
              </button>
            )}
          </span>
        ))}
      </div>

      <form onSubmit={handleAdd} className="flex gap-2">
        <Input
          placeholder="Новый канал..."
          aria-label="Название канала"
          disabled={pending}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          className="max-w-xs"
        />
        <Button type="submit" size="sm" disabled={pending || !newName.trim()}>
          <Plus className="size-3.5" />
          Добавить
        </Button>
      </form>
    </div>
  )
}

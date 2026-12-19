"use client"

import { Info } from "lucide-react"
import { Popover } from "@base-ui/react/popover"

interface MetricTooltipProps {
  formula: string
  description?: string
}

export function MetricTooltip({ formula, description }: MetricTooltipProps) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={description ?? formula}
        className="grid size-8 shrink-0 place-items-center rounded text-muted-foreground hover:bg-muted"
        openOnHover
      >
        <Info className="size-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" sideOffset={6} className="z-50">
          <Popover.Popup className="w-72 max-w-[calc(100vw-2rem)] rounded-lg border bg-card p-3 text-sm shadow-lg">
            <Popover.Title className="font-semibold">{description ?? "Расчёт показателя"}</Popover.Title>
            <Popover.Description className="mt-1 text-muted-foreground">{formula}</Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

export const METRIC_FORMULAS = {
  roi: {
    formula: "ROI = (Выручка − Расходы) / Расходы × 100%",
    description: "Возврат на инвестиции в маркетинг",
  },
  romi: {
    formula: "ROMI = (Валовая прибыль до рекламы − Расходы) / Расходы × 100%",
    description: "Возврат на маркетинговые инвестиции",
  },
  cac: {
    formula: "CAC = Расходы / Количество новых клиентов",
    description: "Стоимость привлечения одного клиента",
  },
  ctr: {
    formula: "CTR = Клики / Показы × 100%",
    description: "Кликабельность объявлений",
  },
  cr: {
    formula: "CR = Лиды / Клики × 100%",
    description: "Конверсия из клика в лид",
  },
  cpc: {
    formula: "CPC = Расходы / Клики",
    description: "Стоимость одного клика",
  },
  ltv: {
    formula: "LTV = Средний чек × Кол-во покупок × Срок жизни клиента",
    description: "Пожизненная ценность клиента",
  },
  spend: {
    formula: "Суммарные расходы по всем каналам за период",
    description: "Маркетинговый бюджет",
  },
  revenue: {
    formula: "Суммарная выручка по всем каналам за период",
    description: "Доход от маркетинговых активностей",
  },
} as const

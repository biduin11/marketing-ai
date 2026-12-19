"use client"

import { useState } from "react"
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts"
import type { TimeSeriesPoint } from "@/lib/services/analytics.service"
import { groupByWeek } from "@/lib/analytics-display"

interface AnalyticsChartProps {
  data: TimeSeriesPoint[]
}

type Grouping = "day" | "week"

const LINES = [
  { key: "impressions", label: "Показы", color: "var(--chart-5)", yAxis: "left" },
  { key: "clicks", label: "Клики", color: "var(--chart-4)", yAxis: "left" },
  { key: "leads", label: "Лиды", color: "var(--chart-3)", yAxis: "left" },
  { key: "sales", label: "Продажи", color: "var(--chart-1)", yAxis: "left" },
  { key: "spend", label: "Расходы", color: "var(--chart-2)", yAxis: "right" },
] as const

function formatDate(dateStr: string): string {
  const d = new Date(dateStr)
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short", timeZone: "UTC" })
}

function fmtTick(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}М`
  if (v >= 1000) return `${(v / 1000).toFixed(0)}К`
  return String(v)
}

export function AnalyticsChart({ data }: AnalyticsChartProps) {
  const [grouping, setGrouping] = useState<Grouping>("day")

  if (!data.length) {
    return (
      <div className="flex h-[300px] items-center justify-center rounded-2xl border border-border bg-card">
        <p className="text-sm text-muted-foreground">Нет данных для графика</p>
      </div>
    )
  }

  const chartData = (grouping === "week" ? groupByWeek(data) : data).map(point => ({
    ...point,
    dateLabel: formatDate(point.date),
  }))

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-foreground">
          Динамика по всем каналам
        </h2>
        <select
          aria-label="Группировка по времени"
          className="min-h-11 rounded-md border border-input bg-card px-2 text-sm sm:min-h-9"
          value={grouping}
          onChange={event => setGrouping(event.target.value as Grouping)}
        >
          <option value="day">По дням</option>
          <option value="week">По неделям</option>
        </select>
      </div>

      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={chartData} margin={{ top: 4, right: 0, bottom: 0, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="dateLabel"
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            yAxisId="left"
            tickFormatter={fmtTick}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
            width={44}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tickFormatter={fmtTick}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
            width={44}
          />
          <Tooltip
            itemStyle={{ color: "var(--foreground)" }}
            contentStyle={{
              border: "1px solid var(--border)",
              borderRadius: 8,
              fontSize: 12,
              backgroundColor: "var(--card)",
              padding: "6px 10px",
            }}
            labelStyle={{ fontWeight: 600, marginBottom: 4 }}
          />
          <Legend
            wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
            formatter={(value: string) =>
              <span className="text-foreground">{value}</span>
            }
          />
          {LINES.map((line) => (
            <Line
              key={line.key}
              yAxisId={line.yAxis}
              type="monotone"
              dataKey={line.key}
              name={line.label}
              stroke={line.color}
              strokeWidth={1.5}
              dot={chartData.length === 1 ? { r: 3 } : false}
              activeDot={{ r: 3 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

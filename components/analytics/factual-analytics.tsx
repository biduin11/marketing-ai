"use client"

import { useState } from "react"
import type { Metric } from "@prisma/client"
import { FACT_FIELDS, FACT_LABELS, aggregate, completeTotal, groupChannels, ratio, romi, delta, type FactField, type Aggregate } from "@/lib/services/analytics-facts"

const money = new Set<FactField>(["spend", "revenue", "grossProfit"])
const fmt = (n: number | null, unit = "") => n == null ? "—" : n.toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + unit
const valueLabel = (n: number | null, field: FactField) => fmt(n, money.has(field) ? " ₽" : "")
function Value({ data, field }: { data: Aggregate; field: FactField }) {
  return <><span className="tabular-nums">{valueLabel(data.value, field)}</span>{data.recorded < data.total && <span className="block text-xs font-normal text-muted-foreground">Указано в {data.recorded} из {data.total} записей</span>}</>
}
function Panel({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-border bg-card p-4 sm:p-5"><h2 className="text-base font-semibold">{title}</h2>{description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}<div className="mt-4">{children}</div></section>
}
function Cards({ rows, fields }: { rows: Metric[]; fields: readonly FactField[] }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">{fields.map(field => <div key={field} className="rounded-xl border border-border bg-card p-4"><p className="text-xs font-medium text-muted-foreground">{FACT_LABELS[field]}</p><div className="mt-2 text-xl font-semibold"><Value data={aggregate(rows, field)} field={field} /></div></div>)}</div>
}
function ChannelTable({ rows, fields, title = "По каналам", description }: { rows: Metric[]; fields: readonly FactField[]; title?: string; description?: string }) {
  const groups = groupChannels(rows)
  return <Panel title={title} description={description}><div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="px-3 py-2">Канал</th>{fields.map(f => <th className="px-3 py-2 text-right" key={f}>{FACT_LABELS[f]}</th>)}</tr></thead><tbody className="divide-y divide-border">{groups.map(([name, group]) => <tr key={name}><td className="px-3 py-3 font-medium">{name}</td>{fields.map(f => <td className="px-3 py-3 text-right" key={f}><Value data={aggregate(group, f)} field={f} /></td>)}</tr>)}</tbody></table>{!groups.length && <p className="py-6 text-center text-sm text-muted-foreground">Нет подтверждённых ручных данных за период.</p>}</div></Panel>
}
const ratios = [
  { label: "CTR (клики / показы)", calc: (r: Metric[]) => ratio(r,"clicks","impressions",100), unit: "%" },
  { label: "Стоимость клика (CPC)", calc: (r: Metric[]) => ratio(r,"spend","clicks"), unit: " ₽" },
  { label: "Стоимость лида (CPL)", calc: (r: Metric[]) => ratio(r,"spend","leads"), unit: " ₽" },
  { label: "Лиды / визиты", calc: (r: Metric[]) => ratio(r,"leads","visits",100), unit: "%" },
  { label: "Продажи / лиды", calc: (r: Metric[]) => ratio(r,"sales","leads",100), unit: "%" },
  { label: "Средняя выручка на продажу", calc: (r: Metric[]) => ratio(r,"revenue","sales"), unit: " ₽" },
  { label: "CAC (расходы / новые клиенты)", calc: (r: Metric[]) => ratio(r,"spend","newCustomers"), unit: " ₽" },
  { label: "ROAS (выручка / расходы)", calc: (r: Metric[]) => ratio(r,"revenue","spend",100), unit: "%" },
  { label: "ROMI ((валовая прибыль − расходы) / расходы)", calc: romi, unit: "%" },
]
function Ratios({ rows }: { rows: Metric[] }) {
  return <Panel title="Расчётные показатели" description="Рассчитаны из ручных данных только при наличии всех необходимых значений в выбранных записях. Это отношения учтённых величин, а не конверсии одной когорты."><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{ratios.map(r => <div key={r.label} className="rounded-xl border border-border p-3"><p className="text-xs text-muted-foreground">{r.label}</p><p className="mt-1 text-lg font-semibold">{fmt(r.calc(rows),r.unit)}</p></div>)}</div></Panel>
}
function Timeline({ rows }: { rows: Metric[] }) {
  const days = new Map<string, Metric[]>()
  for (const m of rows) { const day = new Date(m.date).toISOString().slice(0,10); const group = days.get(day) ?? []; group.push(m); days.set(day,group) }
  const [field,setField] = useState<FactField>("leads")
  const data = [...days.entries()].sort(([a],[b]) => a.localeCompare(b)).map(([day,group]) => ({day, ...aggregate(group,field)}))
  const max = Math.max(0,...data.map(d => Math.abs(d.value ?? 0)))
  return <Panel title="Динамика по дням" description="Показаны только даты с введёнными данными. Пропущенные дни не считаются нулями.">
    <select value={field} onChange={e => setField(e.target.value as FactField)} aria-label="Показатель динамики" className="mb-4 rounded-md border border-input bg-card p-2 text-sm">{FACT_FIELDS.map(f => <option key={f} value={f}>{FACT_LABELS[f]}</option>)}</select>
    <div className="max-h-80 space-y-2 overflow-auto">{data.map(d => <div key={d.day} className="grid grid-cols-[90px_1fr_minmax(75px,auto)] items-center gap-3 text-xs"><span className="text-muted-foreground">{d.day}</span><div className="h-2 overflow-hidden rounded-full bg-muted">{d.value != null && <div className="h-full rounded-full bg-foreground" style={{width: (max ? Math.abs(d.value)/max*100 : 0)+"%"}} />}</div><div className="text-right"><Value data={d} field={field} /></div></div>)}</div>
    {!data.length && <p className="text-sm text-muted-foreground">Нет данных для графика.</p>}
  </Panel>
}
function Attribution({ rows }: { rows: Metric[] }) {
  const groups = groupChannels(rows)
  return <Panel title="Зафиксированное распределение по каналам" description="Ручная привязка показателей к каналу. Истории касаний и сквозной атрибуции нет, поэтому модель первого, последнего или линейного касания не рассчитывается."><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="p-3">Канал</th><th className="p-3 text-right">Лиды</th><th className="p-3 text-right">Доля лидов</th><th className="p-3 text-right">Выручка</th><th className="p-3 text-right">Доля выручки</th></tr></thead><tbody>{groups.map(([name, group]) => <tr key={name} className="border-b border-border"><td className="p-3">{name}</td>{(["leads","revenue"] as const).map(f => { const total = completeTotal(rows,f), sub = completeTotal(group,f); return <td key={f} className="p-3 text-right" colSpan={2}><div className="grid grid-cols-2 gap-3"><div><Value data={aggregate(group,f)} field={f} /></div><div>{fmt(total != null && total > 0 && sub != null ? sub/total*100 : null,"%")}</div></div></td> })}</tr>)}</tbody></table>{!groups.length && <p className="py-4 text-sm text-muted-foreground">Нет данных по каналам.</p>}</div></Panel>
}
function Forecast({ budget, conversionRate, avgCheck }: { budget: number | null; conversionRate: number | null; avgCheck: number | null }) {
  const [spend,setSpend] = useState(budget == null ? "" : String(budget))
  const [cpl,setCpl] = useState("")
  const [conversion,setConversion] = useState(conversionRate == null ? "" : String(conversionRate))
  const [check,setCheck] = useState(avgCheck == null ? "" : String(avgCheck))
  const [margin,setMargin] = useState("")
  function num(v: string) { const n = Number(v); return v.trim() && Number.isFinite(n) && n >= 0 ? n : null }
  const s=num(spend), c=num(cpl), cr=num(conversion), a=num(check), m=num(margin)
  const leads = s != null && c != null && c > 0 ? s/c : null
  const sales = leads != null && cr != null && cr <= 100 ? leads*cr/100 : null
  const revenue = sales != null && a != null ? sales*a : null
  const gross = revenue != null && m != null && m <= 100 ? revenue*m/100 : null
  const forecastRomi = gross != null && s != null && s>0 ? (gross-s)/s*100 : null
  const fields: [string,string,(v:string)=>void,number?][] = [["Плановый бюджет (₽)",spend,setSpend],["Стоимость лида (₽)",cpl,setCpl],["Плановая конверсия (%)",conversion,setConversion,100],["Средний чек (₽)",check,setCheck],["Валовая маржа (%)",margin,setMargin,100]]
  return <Panel title="Сценарный калькулятор ROMI" description="Это прогноз, не отчёт о фактических продажах. Значения из карточки проекта и введённые вами сценарные параметры не подмешиваются к аналитике. Без стоимости лида, конверсии, среднего чека или маржи соответствующий результат не рассчитывается.">
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{fields.map(([label,value,set,max]) => <label key={label} className="space-y-1 text-sm"><span>{label}</span><input type="number" min="0" max={max} step="any" placeholder="Не задано" value={value} onChange={e => set(e.target.value)} className="block w-full rounded-md border border-input bg-background p-2" /></label>)}</div>
    <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Лиды",leads,""],["Продажи",sales,""],["Выручка",revenue," ₽"],["Прогноз ROMI",forecastRomi,"%"]].map(([label,v,u]) => <div key={String(label)} className="rounded-xl border border-border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold">{fmt(v as number|null,String(u))}</p></div>)}</div>
  </Panel>
}
interface Props {
  tab: string; current: Metric[]; previous: Metric[]; prevPeriod: string; initialChannel?: string
  budget: number|null; conversionRate: number|null; avgCheck: number|null; onMetrika: () => void
}
export function FactualAnalytics({ tab,current,previous,prevPeriod,initialChannel,budget,conversionRate,avgCheck,onMetrika }: Props) {
  const [channel,setChannel] = useState(initialChannel ?? "")
  const selected = channel ? current.filter(m => m.channel===channel) : current
  const traffic = ["impressions","clicks","visits","leads"] as const
  const business = ["spend","revenue","leads","sales","newCustomers","grossProfit"] as const
  return <div className="space-y-5">
    {tab !== "roi" && <p className="text-xs text-muted-foreground">Источник: подтверждённые ручные записи за выбранный период. «—» означает отсутствие данных; 0 — явно введённый ноль. Частичные суммы помечены покрытием. Статистика сайта находится отдельно в Яндекс Метрике.</p>}
    {tab === "overview" && <><Cards rows={current} fields={business} /><Timeline rows={current} /><Ratios rows={current} /><ChannelTable rows={current} fields={FACT_FIELDS} /></>}
    {tab === "content" && <><Panel title="Показатели публикаций" description="Нет подключённого сервиса со статистикой отдельных публикаций. Сгенерированный контент-план не является публикациями или их результатами."><p className="text-sm text-muted-foreground">Ниже — только введённые данные каналов, не результаты конкретных постов.</p></Panel><ChannelTable rows={current} fields={traffic} /></>}
    {tab === "audience" && <><Panel title="Аудитория сайта" description="Возраст, география, устройства и посещаемость не выводятся из AI-персон или рекламных показов."><button onClick={onMetrika} className="text-sm underline">Открыть отчёт Яндекс Метрики</button></Panel><Cards rows={current} fields={traffic} /></>}
    {tab === "channels" && <><select aria-label="Канал" value={channel} onChange={e=>setChannel(e.target.value)} className="rounded-md border border-input bg-card p-2 text-sm"><option value="">Все каналы</option>{[...new Set([...current.map(m=>m.channel), ...(channel ? [channel] : [])])].map(c=><option key={c}>{c}</option>)}</select><Cards rows={selected} fields={FACT_FIELDS}/><ChannelTable rows={selected} fields={FACT_FIELDS}/><Ratios rows={selected}/><Timeline rows={selected}/></>}
    {tab === "campaigns" && <><Panel title="Кампании" description="Записей с идентификатором рекламной кампании нет. Нельзя приписывать каналу результаты отдельных кампаний."><p className="text-sm text-muted-foreground">Отображаются учтённые расходы и результаты по каналам.</p></Panel><Cards rows={current} fields={business}/><ChannelTable rows={current} fields={business}/><Ratios rows={current}/></>}
    {tab === "conversions" && <><Cards rows={current} fields={["impressions","clicks","visits","leads","sales","newCustomers"]}/><Ratios rows={current}/><ChannelTable rows={current} fields={["clicks","visits","leads","sales","newCustomers"]}/></>}
    {tab === "attribution" && <Attribution rows={current}/>}
    {tab === "comparison" && <Panel title="Сравнение с предыдущим периодом" description={"Предыдущий: "+prevPeriod+". Сравниваются только учтённые суммы при полном заполнении полей и одинаковом наборе каналов; это не подтверждает полноту календарных периодов."}><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="border-b border-border text-xs text-muted-foreground"><tr><th className="p-3 text-left">Показатель</th><th className="p-3 text-right">Текущий</th><th className="p-3 text-right">Предыдущий</th><th className="p-3 text-right">Изменение</th></tr></thead><tbody className="divide-y divide-border">{FACT_FIELDS.map(f=><tr key={f}><td className="p-3">{FACT_LABELS[f]}</td><td className="p-3 text-right"><Value data={aggregate(current,f)} field={f}/></td><td className="p-3 text-right"><Value data={aggregate(previous,f)} field={f}/></td><td className="p-3 text-right">{fmt(delta(current,previous,f),"%")}</td></tr>)}</tbody></table></div></Panel>}
    {tab === "ai" && <><Panel title="Проверка полноты данных" description="Без условных баллов эффективности, отраслевых норм и предположений о причинах."><ul className="space-y-2 text-sm">{!current.length ? <li>В выбранном периоде нет подтверждённых ручных показателей. Добавьте фактические данные.</li> : FACT_FIELDS.map(f=>{ const a=aggregate(current,f); return a.recorded<a.total ? <li key={f}>Уточните «{FACT_LABELS[f]}»: заполнено {a.recorded} из {a.total} записей.</li> : <li key={f}>«{FACT_LABELS[f]}»: заполнено во всех {a.total} записях.</li> })}</ul></Panel><Ratios rows={current}/></>}
    {tab === "roi" && <Forecast budget={budget} conversionRate={conversionRate} avgCheck={avgCheck}/>}
  </div>
}

import type { FieldKey } from "@/lib/business-research/profile"

export const sections: { title: string; fields: Partial<Record<FieldKey, string>> }[] = [
  { title: "Компания", fields: {
    name: "Название", niche: "Вид деятельности", regions: "Регионы", products: "Продукты и услуги",
    productsDetailed: "Карточки продуктов", avgCheck: "Средний чек, ₽", dealCycle: "Цикл сделки",
    brandTone: "Тон коммуникации", brandWords: "Слова бренда",
  } },
  { title: "Клиенты", fields: {
    clientType: "Тип клиентов", audienceSegments: "Сегменты", clientValues: "Ценности клиентов",
    objections: "Возражения", clientLanguage: "Язык клиентов",
  } },
  { title: "Маркетинг", fields: {
    goals: "Бизнес-цель", currentChannels: "Каналы", budget: "Бюджет, ₽", marketingGoal: "Маркетинговая цель",
    website: "Сайт", instagram: "Instagram", vk: "ВКонтакте", telegram: "Telegram", youtube: "YouTube",
    tiktok: "TikTok", otherSocials: "Другие ссылки", yandexMaps: "Яндекс Карты", twogis: "2ГИС", proofFacts: "Подтверждающие факты",
  } },
  { title: "Показатели", fields: {
    margin: "Маржа, %", conversionRate: "Конверсия, %", currentCpl: "CPL, ₽",
    leadsPerMonth: "Лиды в месяц", salesPerMonth: "Продажи в месяц",
  } },
  { title: "Конкуренты", fields: { competitorsDetailed: "Карточки конкурентов" } },
]

export const numericFields = new Set<FieldKey>([
  "avgCheck", "budget", "margin", "conversionRate", "currentCpl", "leadsPerMonth", "salesPerMonth",
])

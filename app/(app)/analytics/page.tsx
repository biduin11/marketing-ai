import { BarChart3 } from "lucide-react"
import { EmptyState } from "@/components/empty-state"
import { AnalyticsView } from "@/components/analytics/analytics-view"
import { getActiveProjectId } from "@/lib/actions/active-project"
import { getProject } from "@/lib/actions/projects"
import { listAnalyticsRecords } from "@/lib/actions/metrics"
import { getChannels } from "@/lib/actions/channels"
import { getYandexMetrikaIntegration } from "@/lib/actions/yandex-metrika"

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ channel?: string; tab?: string }> }) {
  const { channel, tab } = await searchParams
  const projectId = await getActiveProjectId()

  if (!projectId) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState
          icon={BarChart3}
          title="Нет активного проекта"
          description="Создайте или выберите проект, чтобы видеть аналитику."
        />
      </div>
    )
  }

  const project = await getProject(projectId)
  if (!project) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState
          icon={BarChart3}
          title="Проект не найден"
          description="Выберите другой проект в переключателе."
        />
      </div>
    )
  }

  const [metrics, channelItems, yandexMetrikaIntegration] = await Promise.all([
      listAnalyticsRecords(projectId),
      getChannels(projectId),
      getYandexMetrikaIntegration(projectId),
    ])
  const channels = channelItems.map(c => c.name)

  return (
    <AnalyticsView
      key={project.id}
      initialChannel={typeof channel === "string" ? channel : undefined}
      initialTab={tab === "campaigns" || tab === "metrika" || tab === "overview" ? tab : undefined}
      projectId={project.id}
      metrics={metrics}
      channels={channels}
      budget={project.budget ?? null}
      conversionRate={project.conversionRate ?? null}
      avgCheck={project.avgCheck ?? null}
      yandexMetrikaIntegration={yandexMetrikaIntegration}
    />
  )
}

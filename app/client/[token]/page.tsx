import type { Metadata } from "next"
import { getProjectByToken } from "@/lib/actions/clientAccess"
import { ClientDashboard } from "@/components/client/client-dashboard"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Дашборд проекта",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

export default async function ClientPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const data = await getProjectByToken(token)

  if (!data) {
    return (
      <main className="flex min-h-dvh p-6 items-center justify-center bg-background">
        <div className="text-center">
          <h1 className="mb-2 text-2xl font-semibold text-foreground">
            Ссылка недействительна
          </h1>
          <p className="text-sm text-muted-foreground">
            Попросите владельца проекта прислать новую ссылку.
          </p>
        </div>
      </main>
    )
  }

  return <ClientDashboard data={data} />
}

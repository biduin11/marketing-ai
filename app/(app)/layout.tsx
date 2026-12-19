import { redirect } from "next/navigation"
import { getActiveProjectId } from "@/lib/actions/active-project"
import { auth } from "@/auth"
import { listProjects } from "@/lib/actions/projects"
import { AppShell } from "@/components/app-shell"

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth()
  if (!session?.user) redirect("/login")

  const [projects, activeProjectId] = await Promise.all([listProjects(), getActiveProjectId()])

  const projectItems = projects.map((p) => ({
    id: p.id,
    name: p.name,
    niche: p.niche,
    status: p.status,
  }))

  return (
    <AppShell
      userEmail={session.user.email}
      userName={session.user.name}
      projects={projectItems}
      activeProjectId={activeProjectId}
    >
      {children}
    </AppShell>
  )
}

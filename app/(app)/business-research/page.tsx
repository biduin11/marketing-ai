import { notFound, redirect } from "next/navigation"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { BusinessResearch } from "@/components/business-research/business-research"
import { inputSchema, openQuestions, publicLink, questionSchema } from "@/lib/business-research/profile"
import { canonicalSocials, readProfile, readResearchSources } from "@/lib/business-research/service"
import { z } from "zod"

export const maxDuration = 120

export default async function BusinessResearchPage({ searchParams }: {
  searchParams: Promise<{ project?: string }>
}) {
  const userId = (await auth())?.user?.id
  if (!userId) redirect("/login")
  const { project: projectId } = await searchParams
  if (projectId && (typeof projectId !== "string" || projectId.length > 100)) notFound()

  const project = projectId ? await prisma.project.findFirst({
    where: { id: projectId, userId },
    select: { id: true, name: true, niche: true, website: true, regions: true, goals: true,
      socials: true, socialLinks: true, updatedAt: true },
  }) : null
  if (projectId && !project) notFound()

  const draft = await prisma.businessResearchDraft.findUnique({
    where: { userId_scope: { userId, scope: project?.id ?? "new" } },
    include: { runs: {
      where: { status: "RUNNING", expiresAt: { gt: new Date() } },
      take: 1, select: { id: true },
    } },
  })
  const input = inputSchema.safeParse(draft?.input)
  const fields = readProfile(draft?.profile)
  const questions = openQuestions(z.array(questionSchema).catch([]).parse(draft?.questions), fields)
  const evidence = readResearchSources(draft?.sources)
  const sources = [...evidence.current, ...evidence.retained]
  const candidates = draft?.searchStatus === "ambiguous" ? evidence.candidates : []
  const initial = input.success && !draft?.appliedAt ? input.data : {
    name: project?.name ?? "", website: publicLink(project?.website ?? "") ?? "",
    region: project?.regions[0] ?? "", activity: project?.niche ?? "", goal: project?.goals ?? "",
    links: Object.values(canonicalSocials(project)).filter((url) => publicLink(url) !== null).slice(0, 6),
  }

  return <BusinessResearch
    key={draft?.id ?? project?.id ?? "new"}
    projectId={project?.id ?? null}
    projectVersion={project?.updatedAt.toISOString() ?? null}
    baseVersion={draft?.projectVersion?.toISOString() ?? null}
    initial={initial}
    fields={fields}
    sources={sources}
    candidates={candidates}
    questions={questions}
    draftId={draft?.id ?? null}
    revision={draft?.revision ?? 0}
    hasInputs={input.success && !draft?.appliedAt}
    status={draft?.appliedAt ? null : draft?.searchStatus ?? null}
    running={Boolean(draft?.runs.length)}
  />
}

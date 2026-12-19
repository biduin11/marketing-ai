import type { Project, BriefType } from "@prisma/client"
import { routeAI } from "@/lib/ai/router"
import type { PlanName } from "@/lib/config/plans"
import { briefContentSchema, type BriefContent } from "@/lib/ai/schemas/brief"
import { briefsSystem, buildBriefInput, type CompanyCard } from "@/lib/ai/prompts/briefs"
import type { PsychotypeKey } from "@/lib/ai/schemas/psychotypes"
import { buildSystemPrompt } from "@/lib/marketing-skills"

function toCard(project: Project): CompanyCard {
  return {
    name: project.name,
    niche: project.niche,
    website: project.website,
    regions: project.regions,
    products: project.products,
    competitors: project.competitors,
    budget: project.budget,
    goals: project.goals,
    socials: project.socials,
  }
}

export async function generateBriefContent(
  project: Project,
  plan: PlanName,
  type: BriefType,
  task: string,
  psychotype: PsychotypeKey
): Promise<{ content: BriefContent; model: string }> {
  const card = toCard(project)

  const skillsPrompt = await buildSystemPrompt({
    featureId: "briefs",
    userQuery: `${card.niche}. Цели: ${card.goals}`,
  })

  const system = skillsPrompt ? `${briefsSystem}\n\n---\n\n${skillsPrompt}` : briefsSystem

  const { data, model } = await routeAI({
    userId: project.userId,
    projectId: project.id,
    task: "BRIEFS",
    plan,
    system,
    prompt: buildBriefInput(card, type, task, psychotype),
    schema: briefContentSchema,
  })

  return { content: data, model }
}

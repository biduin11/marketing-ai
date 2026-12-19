import type { Project, AiArtifact } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { routeAI } from "@/lib/ai/router"
import type { PlanName } from "@/lib/config/plans"
import { offerSchema } from "@/lib/ai/schemas/offer"
import {
  offerSystem,
  buildOfferInput,
  type CompanyCard,
} from "@/lib/ai/prompts/offer"
import { computeInputHash } from "@/lib/services/hash"
import { getLatestArtifact, getNextVersion } from "@/lib/services/artifacts"
import { buildSystemPrompt } from "@/lib/marketing-skills"
import { buildClientProfileBlock } from "@/lib/services/clientProfile"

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

export async function generateOffer(
  project: Project,
  plan: PlanName,
  options: { force?: boolean } = {}
): Promise<AiArtifact> {
  const card = toCard(project)

  const [skillsPrompt, clientProfileBlock] = await Promise.all([
    buildSystemPrompt({
      featureId: "offers",
      userQuery: `${card.niche}. Цели: ${card.goals}`,
    }),
    buildClientProfileBlock(project.id),
  ])

  const inputHash = computeInputHash({
    type: "OFFER",
    card,
    plan,
    skillsPrompt,
    clientProfileBlock,
  })

  if (!options.force) {
    const latest = await getLatestArtifact(project.id, "OFFER")
    if (latest && latest.inputHash === inputHash) return latest
  }

  const system = [offerSystem, skillsPrompt, clientProfileBlock]
    .filter(Boolean)
    .join("\n\n---\n\n")

  const { data, model } = await routeAI({
    userId: project.userId,
    projectId: project.id,
    task: "OFFERS",
    plan,
    system,
    prompt: buildOfferInput(card),
    schema: offerSchema,
  })

  const version = await getNextVersion(project.id, "OFFER")
  return prisma.aiArtifact.create({
    data: { projectId: project.id, type: "OFFER", version, payload: data, model, inputHash },
  })
}

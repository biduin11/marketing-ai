import type { Project, AiArtifact } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { routeAI } from "@/lib/ai/router"
import type { PlanName } from "@/lib/config/plans"
import {
  audienceSegmentsSchema,
  buyerPersonaSchema,
  jtbdSchema,
} from "@/lib/ai/schemas/audience"
import {
  audienceSegmentsSystem,
  buyerPersonaSystem,
  jtbdSystem,
  buildAudienceSegmentsInput,
  buildBuyerPersonaInput,
  buildJtbdInput,
  type CompanyCard,
} from "@/lib/ai/prompts/audience"
import { computeInputHash } from "@/lib/services/hash"
import { getLatestArtifact, getNextVersion } from "@/lib/services/artifacts"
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

export async function generateAudienceSegments(
  project: Project,
  plan: PlanName,
  options: { force?: boolean } = {}
): Promise<AiArtifact> {
  const card = toCard(project)

  const skillsPrompt = await buildSystemPrompt({
    featureId: "audience",
    userQuery: `${card.niche}. Цели: ${card.goals}`,
  })

  const inputHash = computeInputHash({ type: "AUDIENCE_SEGMENTS", card, plan, skillsPrompt })

  if (!options.force) {
    const latest = await getLatestArtifact(project.id, "AUDIENCE_SEGMENTS")
    if (latest && latest.inputHash === inputHash) return latest
  }

  const system = skillsPrompt ? `${audienceSegmentsSystem}\n\n---\n\n${skillsPrompt}` : audienceSegmentsSystem

  const { data, model } = await routeAI({
    userId: project.userId,
    projectId: project.id,
    task: "AUDIENCE",
    plan,
    system,
    prompt: buildAudienceSegmentsInput(card),
    schema: audienceSegmentsSchema,
  })

  const version = await getNextVersion(project.id, "AUDIENCE_SEGMENTS")
  return prisma.aiArtifact.create({
    data: { projectId: project.id, type: "AUDIENCE_SEGMENTS", version, payload: data, model, inputHash },
  })
}

export async function generateBuyerPersona(
  project: Project,
  plan: PlanName,
  options: { force?: boolean } = {}
): Promise<AiArtifact> {
  const card = toCard(project)

  const skillsPrompt = await buildSystemPrompt({
    featureId: "audience",
    userQuery: `${card.niche}. Цели: ${card.goals}`,
  })

  const inputHash = computeInputHash({ type: "BUYER_PERSONA", card, plan, skillsPrompt })

  if (!options.force) {
    const latest = await getLatestArtifact(project.id, "BUYER_PERSONA")
    if (latest && latest.inputHash === inputHash) return latest
  }

  const system = skillsPrompt ? `${buyerPersonaSystem}\n\n---\n\n${skillsPrompt}` : buyerPersonaSystem

  const { data, model } = await routeAI({
    userId: project.userId,
    projectId: project.id,
    task: "AUDIENCE",
    plan,
    system,
    prompt: buildBuyerPersonaInput(card),
    schema: buyerPersonaSchema,
  })

  const version = await getNextVersion(project.id, "BUYER_PERSONA")
  return prisma.aiArtifact.create({
    data: { projectId: project.id, type: "BUYER_PERSONA", version, payload: data, model, inputHash },
  })
}

export async function generateJtbd(
  project: Project,
  plan: PlanName,
  options: { force?: boolean } = {}
): Promise<AiArtifact> {
  const card = toCard(project)

  const skillsPrompt = await buildSystemPrompt({
    featureId: "audience",
    userQuery: `${card.niche}. Цели: ${card.goals}`,
  })

  const inputHash = computeInputHash({ type: "JTBD", card, plan, skillsPrompt })

  if (!options.force) {
    const latest = await getLatestArtifact(project.id, "JTBD")
    if (latest && latest.inputHash === inputHash) return latest
  }

  const system = skillsPrompt ? `${jtbdSystem}\n\n---\n\n${skillsPrompt}` : jtbdSystem

  const { data, model } = await routeAI({
    userId: project.userId,
    projectId: project.id,
    task: "AUDIENCE",
    plan,
    system,
    prompt: buildJtbdInput(card),
    schema: jtbdSchema,
  })

  const version = await getNextVersion(project.id, "JTBD")
  return prisma.aiArtifact.create({
    data: { projectId: project.id, type: "JTBD", version, payload: data, model, inputHash },
  })
}

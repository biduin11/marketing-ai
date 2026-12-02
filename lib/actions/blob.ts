"use server"

import { put } from "@vercel/blob"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"

export async function uploadReportPdf(
  projectId: string,
  artifactId: string,
  base64DataUri: string
): Promise<{ success: true; url: string } | { success: false; error: string }> {
  const session = await auth()
  if (!session?.user?.id) return { success: false, error: "Не авторизован" }

  const project = await prisma.project.findFirst({
    where: { id: projectId, userId: session.user.id },
  })
  if (!project) return { success: false, error: "Нет доступа" }

  if (typeof artifactId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(artifactId)) return { success: false, error: "Неверный отчёт" }
  const artifact = await prisma.aiArtifact.findFirst({ where: { id: artifactId, projectId }, select: { id: true } })
  if (!artifact) return { success: false, error: "Отчёт не найден" }
  if (typeof base64DataUri !== "string" || base64DataUri.length > 3_900_000 || !base64DataUri.startsWith("data:application/pdf;base64,")) return { success: false, error: "Неверный формат или размер PDF" }
  try {
    const base64 = base64DataUri.split(",")[1]
    if (!base64) return { success: false, error: "Неверный формат PDF" }

    const buffer = Buffer.from(base64, "base64")
    if (buffer.length > 2_900_000 || buffer.subarray(0, 5).toString("ascii") !== "%PDF-") return { success: false, error: "Неверный формат или размер PDF" }
    const filename = `reports/${projectId}/${artifactId}.pdf`

    const blob = await put(filename, buffer, {
      access: "public",
      addRandomSuffix: true,
      contentType: "application/pdf",
    })

    return { success: true, url: blob.url }
  } catch {
    return { success: false, error: "Не удалось загрузить PDF" }
  }
}

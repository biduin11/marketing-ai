import { afterEach, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  projects: vi.fn(), attempts: vi.fn(), metrics: vi.fn(), generate: vi.fn(),
}))
vi.mock("@/lib/prisma", () => ({ prisma: {
  project: { findMany: mocks.projects },
  aiUsageAttempt: { groupBy: mocks.attempts },
  metric: { findMany: mocks.metrics },
} }))
vi.mock("@/lib/services/director.service", () => ({ generateDirectorAnalysis: mocks.generate }))
vi.mock("@/lib/services/inbox.service", () => ({ createInternalSignal: vi.fn() }))

import { GET } from "../app/api/cron/director/route"

afterEach(() => {
  vi.resetAllMocks()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

it("processes a bounded batch and starts with projects that have waited longest", async () => {
  vi.stubEnv("CRON_SECRET", "test-secret")
  const now = vi.spyOn(Date, "now").mockReturnValue(0)
  const projects = ["a", "b", "c", "d", "e"].map(id => ({ id, user: { plan: "PRO", planExpiresAt: null } }))
  mocks.projects.mockResolvedValue(projects)
  mocks.attempts.mockResolvedValue([{ projectId: "a", _max: { createdAt: new Date(5000) } }])
  mocks.metrics.mockResolvedValue([])

  let release!: () => void
  const pause = new Promise<void>(resolve => { release = resolve })
  mocks.generate.mockImplementation(async () => {
    await pause
    return { payload: null }
  })

  const result = GET(new Request("https://example.test/api/cron/director", {
    headers: { Authorization: "Bearer test-secret" },
  }))
  try {
    await vi.waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(4))
    expect(mocks.generate.mock.calls.map(([project]) => project.id)).toEqual(["b", "c", "d", "e"])
    expect(mocks.generate.mock.calls.every((args) => args[3].timeoutMs === 45_000)).toBe(true)
    now.mockReturnValue(100_001)
  } finally {
    release()
  }
  expect(await (await result).json()).toEqual({ processed: 4, errors: [], deferred: 1, total: 5 })
})

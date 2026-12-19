BEGIN;
CREATE TABLE IF NOT EXISTS "AiUsageAttempt" (
  "id" TEXT PRIMARY KEY, "requestId" TEXT NOT NULL, "userId" TEXT, "projectId" TEXT,
  "task" TEXT NOT NULL, "plan" TEXT NOT NULL, "provider" TEXT NOT NULL, "model" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'STARTED', "isFallback" BOOLEAN NOT NULL DEFAULT FALSE,
  "inputTokens" INTEGER, "outputTokens" INTEGER, "durationMs" INTEGER, "estimatedCostUsd" DOUBLE PRECISION,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "AiUsageAttempt_userId_createdAt_idx" ON "AiUsageAttempt" ("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "AiUsageAttempt_projectId_createdAt_idx" ON "AiUsageAttempt" ("projectId", "createdAt");
CREATE INDEX IF NOT EXISTS "AiUsageAttempt_requestId_idx" ON "AiUsageAttempt" ("requestId");
COMMIT;

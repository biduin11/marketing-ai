ALTER TYPE "ArtifactType" ADD VALUE IF NOT EXISTS 'BUSINESS_RESEARCH';

CREATE TYPE "BusinessResearchRunStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED');

CREATE TABLE "BusinessResearchDraft" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "projectId" TEXT REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "scope" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "input" JSONB,
  "profile" JSONB,
  "sources" JSONB,
  "questions" JSONB,
  "searchStatus" TEXT,
  "appliedAt" TIMESTAMP(3),
  "projectVersion" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "BusinessResearchDraft_userId_scope_key" ON "BusinessResearchDraft"("userId", "scope");
CREATE INDEX "BusinessResearchDraft_projectId_idx" ON "BusinessResearchDraft"("projectId");

CREATE TABLE "BusinessResearchRun" (
  "id" TEXT PRIMARY KEY,
  "draftId" TEXT REFERENCES "BusinessResearchDraft"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "inputHash" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "status" "BusinessResearchRunStatus" NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "artifactId" TEXT REFERENCES "AiArtifact"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "model" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "BusinessResearchRun_artifactId_key" ON "BusinessResearchRun"("artifactId");
CREATE UNIQUE INDEX "BusinessResearchRun_userId_requestId_key" ON "BusinessResearchRun"("userId", "requestId");
CREATE INDEX "BusinessResearchRun_userId_createdAt_status_idx" ON "BusinessResearchRun"("userId", "createdAt", "status");
CREATE INDEX "BusinessResearchRun_draftId_inputHash_idx" ON "BusinessResearchRun"("draftId", "inputHash");

CREATE TABLE "BusinessResearchSearchCache" (
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "key" TEXT NOT NULL,
  "lease" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "results" JSONB,
  PRIMARY KEY ("userId", "key")
);
CREATE INDEX "BusinessResearchSearchCache_expiresAt_idx" ON "BusinessResearchSearchCache"("expiresAt");

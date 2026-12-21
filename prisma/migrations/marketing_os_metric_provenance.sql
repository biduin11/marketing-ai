-- Additive, backwards-compatible: no historical records are overwritten or deleted.
-- Run manually in the correct project's Neon SQL Editor before deploying the new code.
BEGIN;
ALTER TABLE "Metric" ADD COLUMN IF NOT EXISTS "source" TEXT;
ALTER TABLE "Metric" ADD COLUMN IF NOT EXISTS "knownFields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Metric" ADD COLUMN IF NOT EXISTS "counterId" TEXT;
COMMIT;

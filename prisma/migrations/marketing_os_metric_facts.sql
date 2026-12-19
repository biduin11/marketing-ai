-- Apply manually in Neon SQL Editor after review, before deploying code that reads these columns.
-- Existing rows deliberately retain NULL; unknown is not zero.
BEGIN;
ALTER TABLE "Metric"
  ADD COLUMN IF NOT EXISTS "visits" INTEGER,
  ADD COLUMN IF NOT EXISTS "sales" INTEGER,
  ADD COLUMN IF NOT EXISTS "newCustomers" INTEGER,
  ADD COLUMN IF NOT EXISTS "grossProfit" DOUBLE PRECISION;
COMMIT;

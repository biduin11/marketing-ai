BEGIN;
CREATE TABLE IF NOT EXISTS "AuthRateLimit" (
  "key" TEXT NOT NULL, "window" TIMESTAMP(3) NOT NULL,
  "count" INTEGER NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("key", "window")
);
CREATE INDEX IF NOT EXISTS "AuthRateLimit_expiresAt_idx" ON "AuthRateLimit" ("expiresAt");
COMMIT;

# Staging release checklist

Verified by local operator at 2475eec: 49/49 unit tests, 12 suites, lint, TypeScript, build (Google Fonts network retry). Recheck after font change.

1. Create an isolated Neon staging branch from the current database; keep production credentials out of staging. Take a backup/restore point before any production change. Confirm the staging connection string points to staging.
2. Run the following manual SQL files in order in the staging SQL Editor:
   - prisma/migrations/marketing_os_metric_facts.sql
   - prisma/migrations/marketing_os_ai_usage.sql
   - prisma/migrations/marketing_os_auth_rate_limit.sql
   - prisma/migrations/marketing_os_ai_usage_cutover.sql (record the fixed cutover when switching traffic, not earlier on production).
3. Confirm schema and row counts; existing Metric facts should remain NULL unless explicitly populated. Never execute prisma migrate deploy automatically.
4. Configure staging AUTH_SECRET, CRON_SECRET, provider keys with limited budgets and sandbox payment credentials. Disable scheduled generation and production payment webhooks for staging.
5. Exercise login/registration, owner isolation, 5 FREE / 30 PRO quotas, concurrent requests, one fallback per request, payment replay in sandbox, metrics entry and imported visits, client link revocation, local PDF download.
6. Verify build, lint, tsc, and tests at the exact release SHA. Check Russian typography and PDF rendering visually.
7. Only after staging passes and owner approves, coordinate production cutover: pause old AI traffic, apply additive migrations, record cutover, deploy verified SHA, run smoke tests, resume traffic. Roll back application version if necessary; keep additive columns/tables and preserve recorded usage. Do not drop data automatically.

Known policy: failed primary attempts consume one monthly slot; MAX remains unlimited; external search/embeddings not included in AI usage ledger. Historical public Blob PDFs need separate review. Authentication rate-limit rows need retention cleanup. Existing active paid users should be informed about reduced quotas before rollout.

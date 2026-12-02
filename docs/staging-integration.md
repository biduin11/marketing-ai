# Run staging integration tests (PowerShell)

Use the connection string for marker_ai / marketing-os-staging from Neon Console, never production. The suite validates both the endpoint hostname and server branch/project IDs before any write. It uses unique synthetic accounts and cleans up only their own rows. If interrupted, synthetic rows can remain; do not run broad deletes. No real AI provider or payment service is contacted.

```powershell
$env:STAGING_DATABASE_URL = Read-Host "Staging connection string"
$env:RUN_STAGING_INTEGRATION = "1"
npx vitest run --config vitest.integration.config.ts
Remove-Item Env:STAGING_DATABASE_URL, Env:RUN_STAGING_INTEGRATION
```

Normal npm test remains isolated from the database. A passing integration suite is not a browser or external YooKassa sandbox test. Verify trusted proxy headers separately. The staging connection has copied production data; do not share credentials or expose a public preview without access protection.

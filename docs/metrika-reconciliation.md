# Reconcile legacy Yandex Metrika imports before release

The old importer stored rolling 30-day values under the current day and used visits as clicks, users as impressions, and all goal reaches as leads. These records are indistinguishable from manual records because no provenance was stored. Do not blanket-delete or zero them.

1. Back up the database and export affected Metric rows for each integrated project.
2. Review dates and channel names against integration history and manual records.
3. Correct or remove only confirmed erroneous values with the project owner's approval.
4. Apply the metric facts SQL migration before deploying.
5. Sync again in a staging environment and compare daily visits against the Yandex report.
6. New imported rows use the prefix "Метрика: " and contain only visits. Avoid manually duplicating these visits. Old manually entered rows may have missing visits; totals should remain unavailable when data is incomplete.
7. Do not treat imported zero-default financial/ad columns as verified zero. The broader missing-data model for existing columns remains a follow-up.

## Live report (Analytics → Яндекс Метрика)

Connected projects open the website report by default. It queries the selected counter on every open, period change (7/30/90 days including today), goal change, or refresh. No Metric rows are changed by the live report. Visits, users, pageviews, bounce rate, depth, time, sources, devices and the chosen goal come directly from the reporting/management API. The goal is not interpreted as a lead or a sale. API failures and partial/sampled responses are explicitly shown; the general marketing overview and the existing daily visit import remain separate. No database migration or new environment secret is required.

# Reconcile legacy Yandex Metrika imports before release

The old importer stored rolling 30-day values under the current day and used visits as clicks, users as impressions, and all goal reaches as leads. These records are indistinguishable from manual records because no provenance was stored. Do not blanket-delete or zero them.

1. Back up the database and export affected Metric rows for each integrated project.
2. Review dates and channel names against integration history and manual records.
3. Correct or remove only confirmed erroneous values with the project owner's approval.
4. Apply the metric facts SQL migration before deploying.
5. Sync again in a staging environment and compare daily visits against the Yandex report.
6. New imported rows use the prefix "Метрика: " and contain only visits. Avoid manually duplicating these visits. Old manually entered rows may have missing visits; totals should remain unavailable when data is incomplete.
7. Do not treat imported zero-default financial/ad columns as verified zero. The broader missing-data model for existing columns remains a follow-up.

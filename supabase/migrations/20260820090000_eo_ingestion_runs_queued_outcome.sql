-- Adds a "queued" outcome to eo_ingestion_runs, discovered as a real gap
-- while fixing the first live ingest-glofas.yml workflow failure: GloFAS's
-- forecast dataset is fetched via an async submit-then-poll pattern (see
-- scripts/gis/ingest_glofas.py's GlofasStillQueued), and a request that
-- hasn't cleared EWDS's queue within this run's time budget is a genuinely
-- different situation from "no_data_available" (nothing published at all)
-- or "error" (something actually went wrong) -- it's "still processing,
-- try again next run," and deserves its own honest label rather than being
-- forced into one of those two.
alter table public.eo_ingestion_runs drop constraint eo_ingestion_runs_outcome_check;
alter table public.eo_ingestion_runs add constraint eo_ingestion_runs_outcome_check
  check (outcome in ('ingested', 'skipped_unchanged', 'no_data_available', 'queued', 'error'));

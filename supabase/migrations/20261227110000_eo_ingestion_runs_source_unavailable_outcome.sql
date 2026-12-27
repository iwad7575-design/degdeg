-- Adds a "source_unavailable" outcome to eo_ingestion_runs, for when the
-- upstream file server can't be reached or answers with a server error.
--
-- Different from "error" (something is wrong on our side and needs fixing)
-- and from "no_data_available" (the server answered, and nothing new is
-- published). data.chc.ucsb.edu timing out on 24-26 December 2026 was logged
-- as "error" and failed the workflow each day, though there was nothing for
-- us to fix. scripts/gis/ingest_chirps.py now logs an outage with this value
-- and only fails once it has lasted 3 days.
alter table public.eo_ingestion_runs drop constraint eo_ingestion_runs_outcome_check;
alter table public.eo_ingestion_runs add constraint eo_ingestion_runs_outcome_check
  check (outcome in ('ingested', 'skipped_unchanged', 'no_data_available', 'queued', 'source_unavailable', 'error'));

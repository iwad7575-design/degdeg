-- Incremental progress tracking for ingestion_runs (follow-up to MS8's
-- ingestion_observability migration). The forecast-ingestion route now
-- updates succeeded_count/failed_count/heartbeat_at after every batch, not
-- just once at the end -- a run killed mid-batch by the 300s function
-- timeout previously left succeeded_count/failed_count stuck at 0 and
-- finished_at null, with no way to tell how far it actually got.

alter table public.ingestion_runs add column heartbeat_at timestamptz;

comment on column public.ingestion_runs.heartbeat_at is 'Updated after every batch while a run is in progress, and again on completion. If finished_at is null but heartbeat_at is recent, the run was still going (or was killed mid-batch) rather than never started.';

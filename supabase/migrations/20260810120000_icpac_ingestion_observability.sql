-- ICPAC ingestion observability (follow-up to 20260808090000_icpac_cdi).
-- The daily /api/ingest/icpac cron is idempotent by dekad -- once a dekad is
-- fully cached, every subsequent run short-circuits before touching
-- icpac_cdi_readings at all (see lib/data-sources/icpac.ts), which meant the
-- cache table alone couldn't distinguish "checked today, still the same
-- dekad" from "the cron stopped running after the first ingest." This adds
-- a per-invocation log (mirroring ingestion_runs' role for the forecast
-- route) plus a last_checked_at column on the cache table that's updated on
-- every run regardless of outcome -- distinct from fetched_at, which only
-- reflects a row's original write and is never touched by a no-op skip.

create table public.icpac_ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  checked_at timestamptz not null,
  resource_filename text,
  dekad_start date,
  outcome text not null check (outcome in ('ingested', 'skipped_unchanged', 'no_data_available', 'error')),
  regions_updated int,
  error text,
  created_at timestamptz not null default now()
);

comment on table public.icpac_ingestion_runs is 'One row per /api/ingest/icpac invocation, regardless of outcome -- the only way to tell from data whether the daily cron is still firing, since a no-op skip (dekad unchanged) otherwise leaves icpac_cdi_readings untouched.';
comment on column public.icpac_ingestion_runs.resource_filename is 'The HDX resource resolved as latest by findLatestResource() -- null only if no resource could be found at all (outcome no_data_available) before one was resolved.';
comment on column public.icpac_ingestion_runs.dekad_start is 'The dekad the resolved resource describes -- null if no resource was found or its filename failed to parse.';
comment on column public.icpac_ingestion_runs.error is 'Set only when outcome = error; the thrown error''s message.';

alter table public.icpac_ingestion_runs enable row level security;

create policy "icpac_ingestion_runs_admin_only"
  on public.icpac_ingestion_runs for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

alter table public.icpac_cdi_readings add column last_checked_at timestamptz;

comment on column public.icpac_cdi_readings.last_checked_at is 'Updated every time the daily cron confirms this dekad is still the latest one available on HDX, whether or not anything changed -- distinct from fetched_at (set once, at the row''s original insert, never touched by a no-op skip). "We checked and nothing was new" vs. "we never checked" is otherwise indistinguishable from fetched_at alone.';

-- Backfill so existing rows never show a null last_checked_at.
update public.icpac_cdi_readings set last_checked_at = fetched_at where last_checked_at is null;

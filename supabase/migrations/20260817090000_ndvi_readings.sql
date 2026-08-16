-- NDVI (FEWS NET eVIIRS) ingestion -- the third Earth Observation source,
-- following the CHIRPS/ICPAC pattern with one genuine departure: this
-- source publishes an interim reading ~1 day after a dekad ends and
-- silently revises it up to ~30 days later (confirmed by direct
-- observation, not assumed -- see docs/data-sources.md). The CHIRPS/ICPAC
-- tables are idempotent-by-period (one row, upserted in place) specifically
-- because neither of those sources revises a published period after the
-- fact. This table cannot use that shape without silently discarding
-- exactly the "what did we know at assessment time" information the
-- forecast-verification work depends on.
--
-- So: append-only, not upsert-in-place. Every distinct fetch that finds a
-- CHANGED source file (detected via source_last_modified, not filename --
-- eVIIRS reuses the same filename for both the interim and revised
-- versions of a dekad) gets its own new row, never overwriting or deleting
-- the prior one. `status` records, factually rather than predictively,
-- whether a row was the first version ever seen for its period
-- ('interim') or a later version that replaced one ('revised') --
-- matches this schema's existing append-only convention elsewhere
-- (hazard_states, alert_events, health_outcomes).

create table public.ndvi_readings (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  -- Decoded from the raw DN (see scripts/gis/ingest_ndvi.py): ndvi_value =
  -- (dn - 100) / 100, valid range roughly -1.0 to 1.0. Nullable: a woreda
  -- can legitimately have no valid pixel (fully masked/nodata) for a given
  -- period without that being an ingestion failure.
  ndvi_value numeric,
  -- The PRIMARY signal fed to interpret.ts: FEWS NET's own precomputed
  -- percent-of-(2012-2021-mean) product, not something Degdeg computes.
  -- Directly interpretable (78 = "78% of normal") without a conversion
  -- step in the prompt or the UI.
  pct_of_mean numeric,
  status text not null check (status in ('interim', 'revised')),
  source_file text not null,
  -- The HTTP Last-Modified of the downloaded file -- this, not the
  -- filename (identical across interim/revised releases), is what detects
  -- a real revision. Required, not nullable: the whole point of this
  -- column is that every row can prove what its own revision-detection
  -- check was based on.
  source_last_modified timestamptz not null,
  fetched_at timestamptz not null default now(),
  last_checked_at timestamptz not null default now()
);

create index ndvi_readings_region_period_idx on public.ndvi_readings(region_id, period_start, fetched_at desc);

comment on table public.ndvi_readings is 'Append-only (see file header): FEWS NET eVIIRS dekadal NDVI + percent-of-mean anomaly, true polygon zonal mean (scripts/gis/ingest_ndvi.py). Multiple rows per (region_id, period_start) are expected and intentional -- an interim reading and any later revision(s) are both preserved, never overwritten, so what Degdeg knew at any past assessment time stays reconstructable.';
comment on column public.ndvi_readings.status is '''interim'': the first version ever ingested for this (region_id, period_start) -- eVIIRS typically publishes this ~1 day after the dekad ends. ''revised'': a later ingest detected a changed source_last_modified for a period that already had a row -- eVIIRS typically finalizes within ~30 days. Both are factual observations about ingestion history, not predictions about whether more revisions will follow.';
comment on column public.ndvi_readings.pct_of_mean is 'FEWS NET''s own precomputed "percent of 2012-2021 mean" product (see docs/data-sources.md) -- not derived by Degdeg from a separately-stored climatology, unlike CHIRPS. This is the primary evidence lib/ai/interpret.ts uses; ndvi_value is stored alongside for display/audit, not as the driving signal.';

alter table public.ndvi_readings enable row level security;

create policy "ndvi_readings_admin_only"
  on public.ndvi_readings for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

-- GIS/Earth-Observation foundation (Section N pilot: CHIRPS rainfall +
-- anomaly, the first of the planned "current conditions" evidence sources).
-- Three tables, generalized from day one so every EO source after CHIRPS
-- reuses the same shape rather than each minting its own near-duplicate
-- cache/run-log tables (see docs/gis-architecture.md for the full audit
-- this follows from).

-- One row per (variable, region, calendar month) climatology normal. Never
-- computed by Degdeg itself -- always sourced from an existing published
-- climatology product and cited via source_archive, so an anomaly can
-- always answer "anomaly relative to what?" rather than presenting a raw
-- value as if it were self-evidently abnormal.
create table public.climatology_baselines (
  id uuid primary key default gen_random_uuid(),
  variable text not null,
  region_id uuid not null references public.regions(id) on delete cascade,
  -- Which calendar month this normal describes (1-12) -- nullable because a
  -- future non-monthly-cadence variable (e.g. a single annual normal) may
  -- not need it; every row this migration actually seeds does set it.
  month int check (month between 1 and 12),
  baseline_period_start date not null,
  baseline_period_end date not null,
  source_archive text not null,
  mean_value numeric not null,
  stddev_value numeric,
  unit text not null,
  computed_at timestamptz not null default now(),
  unique (variable, region_id, month, baseline_period_start, baseline_period_end)
);

comment on table public.climatology_baselines is 'Per-region, per-variable climatology normals sourced from an existing published product (never computed in-house from raw station/satellite archives) -- every anomaly reading cites the row here it was computed against, so baseline_period/source_archive is always visible, not implicit.';
comment on column public.climatology_baselines.source_archive is 'Human-readable citation of exactly which published climatology this normal came from, e.g. "CHPclim2 v2 monthly, data.chc.ucsb.edu/products/CHPclim/v2/" -- shown wherever this baseline informs a displayed anomaly.';

-- Mirrors icpac_cdi_readings' shape and idempotency convention exactly:
-- one row per (region, period), upserted, never re-fetched once a period
-- is cached.
create table public.chirps_rainfall_readings (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  rainfall_mm numeric not null,
  -- Null when no climatology_baselines row exists yet for this region/month
  -- (e.g. climatology not yet backfilled) -- a missing anomaly must never
  -- be silently treated as zero.
  rainfall_anomaly_pct numeric,
  climatology_baseline_id uuid references public.climatology_baselines(id) on delete set null,
  source_file text not null,
  published_at timestamptz,
  fetched_at timestamptz not null default now(),
  last_checked_at timestamptz,
  unique (region_id, period_start)
);

comment on table public.chirps_rainfall_readings is 'Cached per-woreda CHIRPS v3 pentadal rainfall (true polygon zonal mean, not centroid sampling -- see docs/gis-architecture.md item E) plus its anomaly against climatology_baselines. Populated by the scripts/gis Python job (GitHub Actions), read-only from the TypeScript app -- same split as icpac_cdi_readings/icpac.ts.';
comment on column public.chirps_rainfall_readings.rainfall_mm is 'True zonal mean over the woreda polygon (rasterstats.zonal_stats against regions.geom), not a single centroid pixel sample.';
comment on column public.chirps_rainfall_readings.last_checked_at is 'Updated on every ingestion run regardless of outcome, distinct from fetched_at (set once, at original insert) -- same convention as icpac_cdi_readings.last_checked_at.';

-- Generalized run-log, used by CHIRPS and every EO source after it, so a
-- new source never again needs its own near-duplicate of
-- icpac_ingestion_runs (which is left untouched -- still working, not
-- migrated onto this table).
create table public.eo_ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  source_id text not null,
  checked_at timestamptz not null,
  resource_filename text,
  period_start date,
  outcome text not null check (outcome in ('ingested', 'skipped_unchanged', 'no_data_available', 'error')),
  regions_updated int,
  error text,
  created_at timestamptz not null default now()
);

create index eo_ingestion_runs_source_id_idx on public.eo_ingestion_runs(source_id, checked_at desc);

comment on table public.eo_ingestion_runs is 'One row per Earth-Observation ingestion invocation, regardless of outcome, across every source (source_id distinguishes them) -- the shared, generalized version of icpac_ingestion_runs'' pattern, so "did the cron actually run" stays answerable from data for every future source without a new table each time.';

alter table public.climatology_baselines enable row level security;
alter table public.chirps_rainfall_readings enable row level security;
alter table public.eo_ingestion_runs enable row level security;

-- Same tier as icpac_cdi_readings/icpac_ingestion_runs: ingestion
-- cache/infrastructure, written and read by the service-role pipeline
-- regardless of RLS; staff consume it through the AI's synthesized
-- reasoning and the woreda panel's attribution line, not these tables
-- directly.
create policy "climatology_baselines_admin_only"
  on public.climatology_baselines for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

create policy "chirps_rainfall_readings_admin_only"
  on public.chirps_rainfall_readings for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

create policy "eo_ingestion_runs_admin_only"
  on public.eo_ingestion_runs for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

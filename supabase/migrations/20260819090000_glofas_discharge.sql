-- GloFAS river discharge forecast -- flood phase 2 (phase 1 was HydroRIVERS
-- riverine tagging, 20260818090000_riverine_woredas.sql). The only source in
-- this pipeline whose evidence is genuinely Degdeg-computed from a raw
-- reanalysis archive, not consumed as a precomputed product -- see
-- docs/data-sources.md for the full writeup and docs/gis-architecture.md for
-- the flood-detection sequencing this follows.

-- climatology_baselines gains a column: GloFAS return-period thresholds
-- (Gumbel distribution, fitted via L-moments to annual discharge maxima from
-- the GloFAS-ERA5 reanalysis -- the same fitting method GloFAS's own
-- reporting-points system uses, replicated here since no downloadable
-- threshold grid is published alongside the forecast/reanalysis datasets --
-- confirmed by checking their actual variable lists, not assumed). Unlike
-- every other row in this table (CHIRPS's monthly rainfall normal, sourced
-- from an existing published climatology), this genuinely is a
-- Degdeg-computed baseline -- the table is finally used exactly as its
-- original comment described it could be.
alter table public.climatology_baselines add column return_period_years int check (return_period_years in (2, 5, 20));

comment on column public.climatology_baselines.return_period_years is 'Set only for GloFAS discharge threshold rows (variable = ''glofas_discharge_threshold''): which return period (2/5/20-year) this row''s mean_value represents. Null for every other variable in this table.';
comment on column public.climatology_baselines.mean_value is 'For most rows, a literal climatological mean. For GloFAS threshold rows, this instead holds the fitted Gumbel return-level (threshold) discharge in m3/s -- not a mean -- disambiguated by return_period_years being set. Documented here rather than adding a same-purpose column under a different name, to keep one row shape for the whole table.';

-- One row per (woreda, forecast issue date) -- a new forecast is issued
-- daily and, unlike NDVI, GloFAS forecasts are not revised after issue
-- (no documented revision behavior, unlike eVIIRS), so this follows the
-- CHIRPS/ICPAC upsert-in-place idempotency convention, not NDVI's
-- append-only one.
create table public.glofas_discharge_readings (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id) on delete cascade,
  forecast_issued_at date not null,
  leadtime_hours int not null,
  valid_date date not null,
  -- PRIMARY signal fed to interpret.ts: discharge at the dominant (highest
  -- Strahler order) reach intersecting this woreda, snapped via a 5x5
  -- grid-cell neighborhood max around the reach's midpoint -- see
  -- scripts/gis/ingest_glofas.py and docs/data-sources.md for why a naive
  -- single-point lookup is wrong on a 0.05deg grid (confirmed live: it
  -- silently returned 0 for two real woredas whose actual channel cell was
  -- one cell away).
  discharge_dominant_reach_cms numeric,
  -- SECONDARY, audit/comparison only -- max discharge across every
  -- intersecting major-reach cell for this woreda, not used by
  -- interpret.ts.
  discharge_max_intersecting_cms numeric,
  dominant_reach_stream_order int,
  return_period_class text check (return_period_class in ('below_2yr', '2yr_5yr', '5yr_20yr', 'above_20yr')),
  threshold_2yr_cms numeric,
  threshold_5yr_cms numeric,
  threshold_20yr_cms numeric,
  -- Sanity check (requirement, not an afterthought): flags a reading whose
  -- ratio to this woreda's HydroRIVERS long-term average discharge falls
  -- outside a plausible range, so a repeat of the grid-snap bug (or any
  -- other future extraction fault) surfaces as a flagged row instead of
  -- silently reading as "no risk" because the sampled value happened to be
  -- near zero. A flagged reading is excluded from the signal
  -- lib/data-sources/glofasObserved.ts hands to interpret.ts.
  plausibility_flag boolean not null default false,
  plausibility_note text,
  source_dataset text not null,
  published_at timestamptz,
  fetched_at timestamptz not null default now(),
  last_checked_at timestamptz not null default now(),
  unique (region_id, forecast_issued_at)
);

create index glofas_discharge_readings_region_idx on public.glofas_discharge_readings(region_id, forecast_issued_at desc);

comment on table public.glofas_discharge_readings is 'Cached per-riverine-woreda GloFAS forecast discharge (control forecast, +24h leadtime) plus return-period context. Only riverine woredas (regions.is_riverine) are ever populated -- there is no meaningful discharge signal for a woreda with no major river. Populated by scripts/gis/ingest_glofas.py (GitHub Actions, GloFAS''s real daily cadence), read-only from the TypeScript app.';
comment on column public.glofas_discharge_readings.plausibility_flag is 'True when discharge_dominant_reach_cms falls outside a defensible multiple of this woreda''s HydroRIVERS long-term average (regions.river_max_discharge_cms) -- a data-quality signal, not a flood signal. A flagged row is still stored (for audit) but excluded from what interpret.ts is given, same as a missing reading.';

alter table public.glofas_discharge_readings enable row level security;

create policy "glofas_discharge_readings_admin_only"
  on public.glofas_discharge_readings for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

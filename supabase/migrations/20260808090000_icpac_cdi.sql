-- Section M (ICPAC integration): cache table for the Combined Drought
-- Indicator (CDI). Populated by a separate daily cron
-- (app/api/ingest/icpac) that downloads and parses ICPAC's dekadal CDI
-- GeoTIFF from HDX and samples every woreda centroid, so the main
-- per-woreda ingest route (app/api/ingest/forecast, which runs 11x/day --
-- once per zone) never re-downloads the ~82MB raster itself. It just reads
-- the latest cached row per region -- a fast DB lookup via
-- lib/data-sources/icpac.ts.

create table public.icpac_cdi_readings (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id) on delete cascade,
  dekad_start date not null,
  dekad_end date not null,
  cdi_value int not null check (cdi_value between 0 and 14),
  cdi_class text not null check (
    cdi_class in ('none', 'watch', 'warning', 'alert', 'partial_recovery', 'full_recovery')
  ),
  source_file text not null,
  published_at timestamptz,
  fetched_at timestamptz not null default now(),
  unique (region_id, dekad_start)
);

create index icpac_cdi_readings_region_dekad_idx on public.icpac_cdi_readings(region_id, dekad_start desc);

comment on table public.icpac_cdi_readings is 'Cached per-woreda Combined Drought Indicator readings, parsed from ICPAC''s dekadal GeoTIFF (HDX, CC BY 4.0 -- see docs/data-sources.md). unique(region_id, dekad_start) makes the daily cron idempotent: re-running it for an already-cached dekad only updates fetched_at, never creates a duplicate "new" reading for data that hasn''t actually changed.';
comment on column public.icpac_cdi_readings.cdi_value is 'Raw 0-14 classification value per the EADW-CDI-Factsheet scheme -- 0 is the unclassified/no-drought-signal default, not in the factsheet''s explicit 1-14 table.';
comment on column public.icpac_cdi_readings.cdi_class is 'Derived from cdi_value: 0=none, 1-3=watch, 4-6=warning, 7-10=alert, 11-12=partial_recovery, 13-14=full_recovery.';
comment on column public.icpac_cdi_readings.dekad_start is 'The dekad this reading actually describes (from the source filename, e.g. eadw-cdi-data-2026-06-01.tif) -- not when Degdeg fetched it. A dekad is 10 days: day 1, 11, or 21 of the month through the next boundary.';
comment on column public.icpac_cdi_readings.published_at is 'HDX resource last_modified -- when ICPAC actually made this dekad''s file available, which in practice can lag dekad_start by weeks (observed 3-13 weeks across 2025-2026 resources, not the nominal 10 days). Kept distinct from fetched_at so real staleness can be computed and stated honestly rather than assumed.';

alter table public.icpac_cdi_readings enable row level security;

-- Admin-only, same tier as ingestion_runs/ingestion_errors -- this is
-- ingestion cache/infrastructure, written and read by the service-role
-- cron route regardless of RLS. Staff consume its content through the AI's
-- synthesized drought reasoning and attribution, not this table directly.
create policy "icpac_cdi_readings_admin_only"
  on public.icpac_cdi_readings for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

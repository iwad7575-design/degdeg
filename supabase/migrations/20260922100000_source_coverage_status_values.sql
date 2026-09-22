-- Widens source_coverage.status from a single-value "not available" marker
-- (supabase/migrations/20260922090000_multi_country_regions.sql) to a real
-- two-state field: 'covered' | 'source_not_available'.
--
-- Verified empirically before this was written (direct raster download +
-- rasterio bounds inspection against the real hosted files, not assumed):
--   - CHIRPS's "africa" pentad product (data.chc.ucsb.edu, chirps-v3.0
--     .../pentads/africa/tifs/) spans lon -20..55, lat -40..40 -- covers
--     all three new countries' demo districts, including South Africa.
--   - FEWS NET eVIIRS NDVI's "africa/east" product (the one
--     scripts/gis/ingest_ndvi.py actually downloads today) spans lon
--     21..52, lat -12.5..23 -- does NOT reach South Africa (Vhembe ~-22 to
--     -23.5, West Coast ~-31 to -33.5, both south of -12.5). A real
--     continental-equivalent "africa/southern" product exists at FEWS NET
--     (sa{year}{seq}.zip, actively published) and does cover South Africa,
--     but scripts/gis/ingest_ndvi.py has not been switched to use it --
--     that is a separate follow-up, not part of this migration.
--   - ICPAC (IGAD's own regional centre) does not cover South Africa at
--     all -- already handled before this migration.
--
-- 'covered' is now written explicitly by the ingest scripts for every
-- (region, source) pair among the new demo regions that step-1 verification
-- resolved, rather than left to be inferred from whether a reading row
-- happens to exist yet -- see scripts/gis/ingest_chirps.py,
-- ingest_ndvi.py, ingest_icpac.py.
alter table public.source_coverage drop constraint source_coverage_status_check;
alter table public.source_coverage add constraint source_coverage_status_check
  check (status in ('covered', 'source_not_available'));

comment on table public.source_coverage is 'Explicit, stored per-(region,source) coverage determination -- ''covered'' or ''source_not_available'' -- never inferred from whether a reading row happens to exist yet. See scripts/gis/ingest_chirps.py, ingest_ndvi.py, ingest_icpac.py.';
comment on column public.source_coverage.status is 'covered: this source has real geographic/institutional coverage of this region (a reading may still be temporarily missing -- that''s a separate "no data yet" state, not this). source_not_available: this source structurally does not and will not cover this region (e.g. ICPAC/South Africa, or NDVI''s current africa/east product/South Africa).';

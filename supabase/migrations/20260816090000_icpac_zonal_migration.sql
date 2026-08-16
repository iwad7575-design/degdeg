-- Migrates ICPAC CDI ingestion from centroid-pixel sampling to true polygon
-- zonal statistics (see docs/data-sources.md's ICPAC entry for the measured
-- effect on values, and docs/gis-architecture.md for why). cdi_value was an
-- `int` because a single centroid pixel sample is always a whole classified
-- value; a zonal MEAN over many pixels within a woreda polygon is a
-- fractional number (e.g. 3.4, blending whatever mix of per-pixel classes
-- exists across the polygon) -- cdiValueToClass()'s threshold comparisons
-- (`value <= 3`, etc.) already work correctly on a fractional value, so no
-- classification-logic change was needed, only this column's precision.

alter table public.icpac_cdi_readings alter column cdi_value type numeric;

comment on column public.icpac_cdi_readings.cdi_value is 'A true zonal mean (rasterstats.zonal_stats over the woreda polygon, scripts/gis/ingest_icpac.py) as of 2026-08-16 -- previously a single centroid-pixel sample, always a whole number. Now typically fractional. Per the EADW-CDI-Factsheet scheme, still 0=none, 1-3=watch, 4-6=warning, 7-10=alert, 11-12=partial_recovery, 13-14=full_recovery.';

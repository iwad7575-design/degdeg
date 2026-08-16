# GIS / Earth Observation Architecture (Section N)

Why Degdeg is adding a second evidence layer — "what's actually happening now" (near-real-time Earth Observation) alongside the existing "what's likely to happen next" (Open-Meteo forecast + ICPAC's dekadal drought indicator) — and the decisions made getting there. This is the reference record of the audit/architecture pass; `docs/data-sources.md` documents each integrated source's own specifics (CHIRPS, ICPAC) in detail.

## What already existed before this work (audit summary)

- PostGIS enabled, `regions.geom` a real `geometry(MultiPolygon, 4326)` with a GiST index, `regions_geojson` view, a `woreda_centroids()` RPC computing a true `ST_Centroid()` — but still only a single point per woreda, the only geometry that ever reached application code before this work.
- MapLibre GL JS renders one fixed 3-layer choropleth (fill/line/hover-outline), built once per map mount — no toggleable layer system, no live re-render on data change.
- `lib/data-sources/`'s `DataSource` interface (`{id, displayName, fetchSignals()}`) plus `registry.ts`'s per-source failure isolation was already a solid, reusable extension point — every new source is a new module implementing the interface, registered once.
- `icpac.ts` was the one existing raster pipeline to imitate the *shape* of (cache table, idempotent-by-period, cheap read-only `DataSource` half) but not a flaw to repeat: it samples a single pixel at each woreda's centroid, not a true zonal mean over the polygon.
- No geometry-processing library existed anywhere (no turf, proj4, gdal, or zonal-statistics equivalent) — `geotiff` (npm) can only read raster pixel windows.
- `regions.level` only ever had three values: `region` / `zone` / `woreda`. No kebele (admin4).

## Compute location: GitHub Actions (Python), not Vercel, not (yet) Earth Engine

Vercel's `maxDuration` is capped at 300s, and this ceiling was already being hit by Open-Meteo alone (documented real timeouts: "one run finished at 282s/99 succeeded, another timed out at ~300s/70 succeeded"). Raster downloads plus true polygon zonal statistics across ~100 woredas × several variables is not viable inside that budget. Vercel's role stays exactly what it already was: serve cached results, run the two-stage AI pipeline, never download or process a raster.

**GitHub Actions** gives a 6-hour job timeout (72× Vercel's), the full Python geospatial stack via plain `pip install` (rasterio/rasterstats/geopandas — no Docker needed), and its own cron independent of the Vercel deploy lifecycle. Free at this data volume (pentadal/dekadal jobs, not per-minute). A failed run is isolated per-workflow, the same way `registry.ts` already isolates per-source failures — a failure just means Vercel keeps serving the last cached value, using the same `fetched_at`/`last_checked_at`/`*_ingestion_runs` staleness machinery already built for ICPAC.

**Google Earth Engine** was evaluated and parked, not adopted:
- Earth Engine's free/noncommercial tier explicitly excludes "long-term operational needs and repeated periodic tasks" from its Government Research Activities carve-out — exactly what a nightly/pentadal ingestion cron is. Taken alone, AHRI running Degdeg operationally on the free tier would require a paid commercial account.
- However, the same terms state the non-commercial-only restriction "does not apply to... Least Developed Nations," and Ethiopia is a UN/UNCTAD-listed LDC. This is a real, favorable finding, but the public terms don't spell out its exact scope, and a separate monthly compute quota (150 EECU-hours on the default Community tier) is a distinct provision not obviously waived by the same clause.
- **Decision**: do not build anything load-bearing on Earth Engine until AHRI gets written confirmation from Google of eligibility under the LDC clause for this specific operational use. Tracked as a non-blocking parallel inquiry. If confirmed, Earth Engine becomes a legitimate option to reduce compute complexity for harder future products (SAR flood classification, large-scale compositing) — never a dependency the system needs to function.

## Data model decisions

- **Per-source cache tables, not one wide table** — `chirps_rainfall_readings` mirrors `icpac_cdi_readings`'s shape exactly (idempotent by period, `fetched_at` vs. `last_checked_at`), rather than one giant mostly-null table. A `latest_woreda_conditions`-style view can join across sources later if the UI needs one query; not needed yet with two sources.
- **`climatology_baselines`**: generalized (not rainfall-specific) so future variables (NDVI anomaly, soil-moisture anomaly, etc.) reuse the same table. Every anomaly reading cites the baseline row it was computed against — `baseline_period_start/end` and `source_archive` are never implicit.
- **`eo_ingestion_runs`**: generalized run-log (a `source_id` column parameterizes what `icpac_ingestion_runs` did for ICPAC alone at first), used by CHIRPS and, as of 2026-08-16, ICPAC too — `icpac_ingestion_runs` keeps its historical rows but no longer receives new ones.
- **Zonal statistics**: every new source computes a true polygon zonal mean from day one (`rasterstats.zonal_stats()` against `regions.geom`, run in Python where polygon geometry is available directly — sidestepping the old centroid-only `RegionInput` TypeScript type entirely). **Update 2026-08-16**: `icpac.ts` was migrated to the same method (`scripts/gis/ingest_icpac.py`), closing the gap this section originally flagged as a future follow-up. The predicted value shift was real and measured before switching over — see `docs/data-sources.md`'s ICPAC entry for the actual comparison (84/100 woredas near-identical, 14/100 changed classification, systematically concentrated at the `none`/`watch` boundary).
- **Kebele (admin4)**: confirmed via the HDX COD-AB Ethiopia dataset page that only admin0-3 (region/zone/woreda) are published; kebele is explicitly absent, and no other authoritative national kebele boundary source was found. Dropped from the design entirely — no `kebele` value added to `regions.level`, no kebele UI.

## Grounding discipline, preserved

Every new evidence signal gets its own hand-written presence/absence check in `lib/ai/interpret.ts` (`droughtCdiCitationHonest`, `droughtChirpsCitationHonest`, ...), anded into the existing `ok` check — never replacing it, never relying on the zod schema enum alone (which only validates that a cited id is *one of* the known sources, not that it was actually supplied for *this* run). This is the same pattern ICPAC's CDI already established; CHIRPS extends it rather than working around it.

## Pilot sequencing

CHIRPS rainfall + anomaly was built first and alone (strengthens DR-01/DR-02 evidence), proven locally against real production data (real CHIRPS pentad + real woreda polygons) before any GitHub Actions automation existed, then wired into the AI/UI layers, then automated. See `docs/data-sources.md`'s CHIRPS entry for the source-specific details, including two real bugs the raw data itself exposed (a nodata-value mismatch, and a small-polygon zonal-stats gap) — both confirmed and fixed against live data, not assumed.

Future sources (vegetation/NDVI, soil moisture, land surface temperature, flood extent) follow the same path: implement `DataSource`, add a cache table, add a `climatology_baselines` row if an anomaly is needed, extend `interpret.ts` with its own honesty check, extend `RegionPanel.tsx`'s display — one source at a time, each proven against real data before automation, matching the discipline established here.

**Update 2026-08-16 — NDVI (FEWS NET eVIIRS)** built second, same discipline, with one real addition to the pattern: this source revises published data after the fact (~1 day interim, ~30 days to settle), which the CHIRPS/ICPAC idempotent-upsert shape can't represent without silently discarding what was known at assessment time. `ndvi_readings` is append-only instead — see `docs/data-sources.md`'s NDVI entry for the design and the two real bugs (a revision-detection string-format mismatch, on top of the by-now-expected nodata/all_touched checks) found and fixed against live data before this shipped. Also chose NOT to force NDVI's precomputed anomaly into `climatology_baselines` — that table models a baseline *Degdeg* looks up to compute its own anomaly (as CHIRPS does), and forcing a source whose anomaly is precomputed upstream into that shape would have been a worse fit than just documenting the baseline directly.

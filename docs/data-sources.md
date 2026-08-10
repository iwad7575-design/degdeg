# Data Sources

What's actually integrated, what each contributes, and what's documented-but-not-built. See `lib/data-sources/types.ts` for the `DataSource` abstraction every entry below implements (or would implement).

## Integrated

### Open-Meteo

- **What it contributes**: 14-day precipitation and temperature forecast, per woreda centroid, used for both drought and flood interpretation (`lib/data-sources/openMeteo.ts`).
- **Access**: free, no-key REST API (`api.open-meteo.com/v1/forecast`), one HTTP call per point.
- **Cadence**: fetched fresh on every ingest run (daily, per zone).
- **Licence**: Open-Meteo's data is openly licensed for non-commercial and most commercial use; no attribution is contractually required, though the methodology page credits it anyway.
- **Format**: JSON.

### ICPAC — Combined Drought Indicator (CDI)

Added 2026-08. ICPAC (IGAD Climate Prediction and Applications Centre) is a WMO-accredited regional climate centre. Everything below was verified by direct download and parse of a real production file before any integration code was written — not assumed from documentation alone.

- **What it contributes**: a purpose-built agricultural drought classification (0-14 scale: none / watch / warning / alert / partial recovery / full recovery — see the classification table in the EADW-CDI-Factsheet), fed to `lib/ai/interpret.ts` as an *additional* grounded input for the drought assessment only. It never touches flood, and never replaces Open-Meteo — both signals are always available to the drought prompt when a CDI reading exists.
- **What it's built from**: Standardized Precipitation Index (from CHIRPS), a soil-moisture anomaly (JRC's LISFLOOD model), and a satellite vegetation anomaly (FAPAR) — three independent physical signals combined, which is exactly why it's weighted more heavily than short-range rainfall alone for detecting an already-developing drought.
- **Access**: **no live API**. The CDI is distributed as one GeoTIFF raster per dekad (10-day period), uploaded to a yearly HDX (Humanitarian Data Exchange) dataset page (e.g. `igad-region-dekadal-combined-drought-indicator-cdi-2026`). Confirmed reachable via HDX's public CKAN API (`data.humdata.org/api/3/action/package_show`) from a plain server-side `fetch()` — a scripted browser-automation-style client got blocked by bot protection during initial research, but a normal HTTP client works fine, which is how `lib/data-sources/icpac.ts` actually calls it.
- **Format**: GeoTIFF, EPSG:4326 (WGS84), confirmed 0.01° (~1.1km) pixel resolution and single-band by direct parse (`geotiff` npm package) — the factsheet states 0.1°/10km, which doesn't match the actual published raster; the code trusts the observed resolution, not the factsheet number. Each file covers the whole Greater Horn of Africa, ~82MB.
- **Cadence, and the honest gap in it**: nominally dekadal (every 10 days). In practice, **publication lags the dekad it describes by 3-13 weeks**, observed directly across every 2025-2026 resource on HDX (example: the dekad starting 2025-12-21 wasn't published until 2026-01-12; the dekad starting 2026-04-11 wasn't published until 2026-07-07). As of this integration (2026-08-07), the most recently available dekad describes 2026-06-01 — about 9 weeks old. This is not a "sometimes stale" edge case; it is the normal operating latency of this source. `lib/ai/interpret.ts` computes and states this staleness explicitly in the prompt (both "days since the dekad started" and, separately, "days since ICPAC actually published it") and instructs the model to discount a reading past ~30 days old to background context rather than a live measurement — the model's reasoning must say so, and this is enforced (not just prompted): `interpretHazard()` hard-requires `dataSources` to include `"icpac-cdi"` whenever a reading was actually supplied, and hard-rejects it being cited when one wasn't.
- **Ingestion architecture**: a separate once-daily cron (`app/api/ingest/icpac`), deliberately *not* part of the 11 zone-scoped `app/api/ingest/forecast` crons. The raster covers every woreda in one file, so downloading it once per zone (11x/day) would be wasteful and would risk the zone route's own 300-second budget. The cron downloads+parses once, samples all ~100 woreda centroids, and upserts into `icpac_cdi_readings` (`unique(region_id, dekad_start)` makes re-running it for an already-cached dekad a ~1-second no-op — verified live, not just asserted). The per-woreda interpret flow (`lib/data-sources/icpac.ts`'s `icpacSource`) only ever reads that cache; it never downloads or parses anything itself.
- **Licence**: **CC BY 4.0** (Creative Commons Attribution), confirmed via the HDX package metadata (`license_id: "cc-by"`). Attribution is a real requirement, not a courtesy — `RegionPanel.tsx` shows the ICPAC attribution line wherever a shown assessment's `raw_data.sources` includes an `icpac-cdi` entry (real per-assessment provenance, not a blanket footer), and now shows the reading's actual dekad date alongside it (e.g. "dekad 1 June 2026") — the point being that a ~10-week-old reading should never read as current-day just because it's the freshest one available.
- **Honesty framing**: ICPAC is named on the methodology page and `/frameworks` as a real, WMO-accredited data source Degdeg consumes — never as a partner, and never implying the relationship is anything beyond "we use their published, openly-licensed data."
- **Run observability (2026-08-10)**: `/api/ingest/icpac`'s idempotent-by-dekad design means a no-op day (nothing new on HDX) previously left no trace at all in the DB — the cache table alone couldn't distinguish "checked today, nothing changed" from "the cron silently stopped running." `icpac_ingestion_runs` now logs one row per invocation (`ingested` / `skipped_unchanged` / `no_data_available` / `error`, with the resolved resource filename and dekad), and `icpac_cdi_readings.last_checked_at` is bumped on every run — including no-op skips — separately from `fetched_at`, which only reflects a row's original write.

## Documented, not yet built

### Ethiopian Meteorological Institute (EMI)

- **What it would add**: authoritative Ethiopia-specific seasonal forecasts and station observations — likely a meaningful accuracy improvement over Open-Meteo's global model for this specific country, and a second independent voice for drought (alongside ICPAC's regional CDI).
- **What's actually required, per EMI's stated data policy**: a formal written application to EMI's Data Management and Dissemination Department, payment (EMI's data isn't free), and — critically — an *explicit agreement permitting public display of derived outputs*, since EMI's policy restricts third-party redistribution by default. Unlike ICPAC (openly CC BY licensed, no application needed), this is a real institutional relationship to establish before any integration code should be written, not a technical task. Don't build an EMI `DataSource` module speculatively; there is nothing to point it at without that agreement.

### Google Flood Hub

- **What it would add**: the one gap this whole system has been honest about since the original flood-confidence-hard-pinned-to-low decision — Degdeg currently has *no real flood-specific data source*, only local rainfall as a proxy. Google Flood Hub provides actual hydrologic forecasts and flood status for rivers in 150+ countries (including the Shabelle/Fafan/Genale basins relevant to this region), which is exactly the upstream/riverine signal `lib/ai/interpret.ts`'s flood prompt currently says it doesn't have.
- **Access**: a real public API (Flood Forecasting API), free, but currently gated behind a waitlist — Google approves access requests individually and states response times can run to several months. Licensed CC BY 4.0, same attribution obligation as ICPAC.
- **What's required**: join the waitlist, wait for approval, then build a `DataSource` module the same shape as `icpac.ts` — the abstraction (Part 1 of this work) exists specifically so that when access arrives, this is additive integration work, not another from-scratch data-source refactor. This is the single highest-value future integration for closing this system's most-discussed limitation.

### DHIS2 (Ethiopia's national health information system)

Not a *climate* data source, but the natural future path for `health_outcomes` (Section E) to fill automatically instead of by hand — see `docs/verification-readiness.md`. Access depends on the same kind of institutional relationship as EMI's, not a technical blocker.

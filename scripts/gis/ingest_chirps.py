"""CHIRPS v3 pentadal rainfall + anomaly ingestion for Degdeg's drought pathway.

Run by .github/workflows/ingest-chirps.yml on a schedule aligned to CHIRPS's
real publish cadence (pentad-end + ~2 days). Can also be run locally/manually
for a one-off proof or backfill -- see scripts/gis/README.md.

Mirrors lib/data-sources/icpac.ts's shape deliberately:
  - idempotent by period (unique(region_id, period_start) in the DB)
  - a no-op skip still bumps last_checked_at, distinct from fetched_at
  - every invocation logs one row to eo_ingestion_runs regardless of outcome
  - the heavy raster work (download, zonal stats) lives entirely here, off
    Vercel; the TypeScript app only ever reads the cache tables this writes

Key difference from icpac.ts: this computes a TRUE polygon zonal mean via
rasterstats against regions.geom, not a single centroid-pixel sample.

Data sources (verified by direct fetch before this was written, not assumed):
  - Rainfall: https://data.chc.ucsb.edu/products/CHIRPS/v3.0/prelim/pentads/africa/tifs/
    chirps-v3.0.{YYYY}.{MM}.{P}.tif -- P is 1-6 (pentad within month; pentad 6
    covers day 26 through month-end). Preliminary product, ~2 days after
    pentad end.
  - Climatology: https://data.chc.ucsb.edu/products/CHPclim/v2/monthly_9090/
    CHPclim2.90-90.{MM}.tif -- 12 monthly precipitation normals, baseline
    period 1991-2020 (confirmed via CHPclim2 documentation), global 0.05deg.
    This is MONTHLY, not pentadal -- pro-rated to pentad length below, which
    is a stated simplification (see PRORATE comment), not hidden.
"""

from __future__ import annotations

import calendar
import os
import sys
import tempfile
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone

import geopandas as gpd
import requests
from rasterstats import zonal_stats
from supabase import Client, create_client

CHIRPS_PENTAD_BASE = "https://data.chc.ucsb.edu/products/CHIRPS/v3.0/prelim/pentads/africa/tifs"
CHPCLIM_BASE = "https://data.chc.ucsb.edu/products/CHPclim/v2/monthly_9090"
# Neither the pentad nor the CHPclim2 GeoTIFFs encode a nodata value in
# their own metadata (src.nodata reads as None for both, confirmed by
# direct inspection) -- but both actually use -9999.0 as their sentinel,
# confirmed by reading real min/max pixel values from both files. Without
# this, rasterstats silently falls back to its own default of -999, which
# does NOT match -9999 and would leave real nodata pixels unmasked.
CHIRPS_NODATA = -9999.0

# Multi-country demo layer (see supabase/migrations/20260922090000_multi_country_regions.sql):
# CHIRPS's own raster already covers the whole of Africa (see the pentad URL
# above), so no per-country bbox clip is needed here -- KEN/UGA/ZAF's
# polygons fall inside the same downloaded raster ETH's do. Verified
# empirically (not assumed): a real 2026-09 pentad tif's own bounds are
# lon -20..55, lat -40..40 (rasterio inspection of a live download), which
# comfortably covers South Africa (as far south as -34.8) as well as Kenya/
# Uganda. The loop below exists so one country's region rows can't block
# another's, and so the per-country counts are visible in the run log.
ENABLED_COUNTRIES = ["ETH", "KEN", "UGA", "ZAF"]
LEAF_LEVEL = {"ETH": "woreda", "KEN": "admin1", "UGA": "admin2", "ZAF": "admin2"}
DISTRICT_BBOX_MARGIN_DEG = 0.25


def compute_district_bboxes(supabase: Client, country: str) -> list[tuple[str, list[float]]]:
    """One buffered bbox per district in `country`, derived from its actual
    ingested boundary geometry -- a LIST, not one box per country (e.g.
    ZAF's two demo districts, Vhembe and West Coast, are at opposite ends of
    South Africa; a single combined box would clip most of the country).
    Diagnostic only here -- this raster's own coverage is already
    continent-wide, see the comment above -- mirrors
    scripts/gis/ingest_glofas.py's identical helper, where the derived boxes
    are the real (if currently unused) per-request extent."""
    result = (
        supabase.table("regions_geojson")
        .select("name_en,geom")
        .eq("country_iso3", country)
        .eq("level", LEAF_LEVEL[country])
        .execute()
    )
    boxes: list[tuple[str, list[float]]] = []
    for row in result.data:
        if row.get("geom") is None:
            continue
        district_gdf = gpd.GeoDataFrame.from_features(
            [{"type": "Feature", "geometry": row["geom"], "properties": {}}], crs="EPSG:4326"
        )
        west, south, east, north = district_gdf.total_bounds
        boxes.append(
            (
                row["name_en"],
                [
                    north + DISTRICT_BBOX_MARGIN_DEG,
                    west - DISTRICT_BBOX_MARGIN_DEG,
                    south - DISTRICT_BBOX_MARGIN_DEG,
                    east + DISTRICT_BBOX_MARGIN_DEG,
                ],
            )
        )
    return boxes


CLIMATOLOGY_BASELINE_START = date(1991, 1, 1)
CLIMATOLOGY_BASELINE_END = date(2020, 12, 31)
CLIMATOLOGY_SOURCE_ARCHIVE = "CHPclim2 v2 monthly climatology, data.chc.ucsb.edu/products/CHPclim/v2/"
SOURCE_ID = "chirps-rainfall"
VARIABLE_RAINFALL_MONTHLY_CLIMATOLOGY = "chirps_rainfall_monthly"

# How many pentads back to probe if the most-recent one isn't published yet
# (mirrors icpac.ts's "check this year, fall back to last year" idea, scaled
# to CHIRPS's much shorter/more predictable publish lag).
MAX_PENTAD_LOOKBACK = 4

# A single real production failure (2026-08-26, run 32954396472) was a
# TLS-handshake read timeout hitting data.chc.ucsb.edu -- confirmed via the
# actual GitHub Actions log, a genuine transient external network blip (the
# very next scheduled run the following day succeeded normally), not a code
# or data-availability bug. Short retry on the two network calls, matching
# the pattern ingest_ndvi.py's download_zip_tif() already uses for the same
# class of problem, so a repeat of this exact blip doesn't cost a failed CI
# run and an email over one bad connection attempt.
HTTP_RETRY_DELAYS_S = [3, 6]


@dataclass
class Pentad:
    year: int
    month: int
    pentad_num: int  # 1-6
    period_start: date
    period_end: date

    @property
    def filename(self) -> str:
        return f"chirps-v3.0.{self.year}.{self.month:02d}.{self.pentad_num}.tif"

    @property
    def url(self) -> str:
        return f"{CHIRPS_PENTAD_BASE}/{self.filename}"


def pentad_containing(d: date) -> Pentad:
    days_in_month = calendar.monthrange(d.year, d.month)[1]
    pentad_num = min(6, ((d.day - 1) // 5) + 1)
    start_day = (pentad_num - 1) * 5 + 1
    end_day = days_in_month if pentad_num == 6 else start_day + 4
    return Pentad(
        year=d.year,
        month=d.month,
        pentad_num=pentad_num,
        period_start=date(d.year, d.month, start_day),
        period_end=date(d.year, d.month, end_day),
    )


def previous_pentad(p: Pentad) -> Pentad:
    prior_day = p.period_start - timedelta(days=1)
    return pentad_containing(prior_day)


def _head_with_retry(url: str, timeout: int) -> requests.Response:
    last_error: Exception | None = None
    for attempt, delay in enumerate([0, *HTTP_RETRY_DELAYS_S]):
        if delay:
            import time

            time.sleep(delay)
        try:
            return requests.head(url, timeout=timeout)
        except requests.exceptions.RequestException as exc:
            last_error = exc
            print(f"  HEAD {url} failed ({exc}), {'retrying' if delay != HTTP_RETRY_DELAYS_S[-1] else 'giving up'}...")
    raise RuntimeError(f"HEAD {url} failed after {len(HTTP_RETRY_DELAYS_S) + 1} attempts") from last_error


def find_latest_published_pentad() -> tuple[Pentad, str] | None:
    """Probes backwards from today's pentad for the newest one that's
    actually published -- mirrors icpac.ts's findLatestResource() dynamic
    discovery instead of assuming today's pentad is already up. Returns the
    pentad plus the server's Last-Modified header (the file's true publish
    time -- distinct from, and not to be confused with, whenever Degdeg
    happens to fetch it)."""
    candidate = pentad_containing(date.today())
    for _ in range(MAX_PENTAD_LOOKBACK):
        resp = _head_with_retry(candidate.url, timeout=30)
        if resp.status_code == 200:
            published_at = resp.headers.get("Last-Modified")
            return candidate, published_at
        candidate = previous_pentad(candidate)
    return None


def download_to_temp(url: str, suffix: str = ".tif") -> str:
    last_error: Exception | None = None
    for attempt, delay in enumerate([0, *HTTP_RETRY_DELAYS_S]):
        if delay:
            import time

            time.sleep(delay)
        try:
            resp = requests.get(url, timeout=300)
            resp.raise_for_status()
            fd, path = tempfile.mkstemp(suffix=suffix)
            with os.fdopen(fd, "wb") as f:
                f.write(resp.content)
            return path
        except requests.exceptions.RequestException as exc:
            last_error = exc
            print(f"  GET {url} failed ({exc}), {'retrying' if delay != HTTP_RETRY_DELAYS_S[-1] else 'giving up'}...")
    raise RuntimeError(f"GET {url} failed after {len(HTTP_RETRY_DELAYS_S) + 1} attempts") from last_error


def load_region_geodataframe(supabase: Client) -> gpd.GeoDataFrame:
    all_rows: list[dict] = []
    for country in ENABLED_COUNTRIES:
        result = (
            supabase.table("regions_geojson")
            .select("id,name_en,geom")
            .eq("country_iso3", country)
            .eq("level", LEAF_LEVEL[country])
            .execute()
        )
        rows = [r for r in result.data if r.get("geom") is not None]
        print(f"  {country}: {len(rows)} region(s)")
        all_rows.extend(rows)

    if not all_rows:
        raise RuntimeError("No region polygons returned from regions_geojson -- refusing to proceed with zero regions")

    features = [
        {"type": "Feature", "geometry": r["geom"], "properties": {"id": r["id"], "name_en": r["name_en"]}}
        for r in all_rows
    ]
    gdf = gpd.GeoDataFrame.from_features(features, crs="EPSG:4326")
    return gdf


def mark_source_coverage(supabase: Client, country: str, status: str) -> None:
    """Writes an explicit source_coverage row (status: 'covered' or
    'source_not_available') for every region in `country`, distinct from a
    merely-absent/present chirps_rainfall_readings row -- a real stored
    determination, not something the UI infers from whether a reading
    happens to exist yet. See supabase/migrations/20260922100000_source_coverage_status_values.sql.
    Idempotent (upsert on region_id,source_id); safe to call every run."""
    regions = (
        supabase.table("regions_geojson")
        .select("id")
        .eq("country_iso3", country)
        .execute()
        .data
    )
    if not regions:
        return
    supabase.table("source_coverage").upsert(
        [{"region_id": r["id"], "source_id": SOURCE_ID, "status": status} for r in regions],
        on_conflict="region_id,source_id",
    ).execute()
    print(f"  marked {len(regions)} {country} region(s) as {status} for {SOURCE_ID}")


def compute_zonal_means(gdf: gpd.GeoDataFrame, raster_path: str) -> dict[str, float]:
    stats = zonal_stats(
        gdf.geometry,
        raster_path,
        stats=["mean"],
        nodata=CHIRPS_NODATA,
        geojson_out=False,
        # Some woredas (e.g. town-level administrative units) are small
        # enough to be comparable to a single ~0.05deg (~5.5km) CHIRPS
        # pixel -- rasterstats' default "pixel center inside polygon" rule
        # can then match zero pixels (confirmed directly: "Kebribayah town",
        # ~7.7km x 5.5km, was silently dropped without this). all_touched
        # includes any pixel the polygon intersects at all, the standard fix
        # for small polygons relative to raster resolution.
        all_touched=True,
    )

    values: dict[str, float] = {}
    for region_id, stat in zip(gdf["id"], stats):
        mean = stat.get("mean")
        if mean is not None:
            values[region_id] = float(mean)
    return values


def ensure_monthly_climatology(
    supabase: Client, gdf: gpd.GeoDataFrame, month: int
) -> dict[str, dict]:
    """Returns {region_id: {"id": baseline_row_id, "mean_value": float}} for
    every woreda's monthly normal, computing+caching any missing ones. A
    climatology month is effectively static (source updates on a multi-year
    cadence, not per-run), so this only re-downloads the ~30MB CHPclim2
    raster when a region is actually missing its baseline, not every run."""
    existing = (
        supabase.table("climatology_baselines")
        .select("id,region_id,mean_value")
        .eq("variable", VARIABLE_RAINFALL_MONTHLY_CLIMATOLOGY)
        .eq("month", month)
        .execute()
    )
    by_region = {row["region_id"]: row for row in existing.data}

    missing_ids = [rid for rid in gdf["id"] if rid not in by_region]
    if not missing_ids:
        return by_region

    url = f"{CHPCLIM_BASE}/CHPclim2.90-90.{month:02d}.tif"
    raster_path = download_to_temp(url)
    try:
        missing_gdf = gdf[gdf["id"].isin(missing_ids)]
        zonal = compute_zonal_means(missing_gdf, raster_path)
    finally:
        os.remove(raster_path)

    rows_to_insert = [
        {
            "variable": VARIABLE_RAINFALL_MONTHLY_CLIMATOLOGY,
            "region_id": region_id,
            "month": month,
            "baseline_period_start": CLIMATOLOGY_BASELINE_START.isoformat(),
            "baseline_period_end": CLIMATOLOGY_BASELINE_END.isoformat(),
            "source_archive": CLIMATOLOGY_SOURCE_ARCHIVE,
            "mean_value": mean_value,
            "unit": "mm/month",
        }
        for region_id, mean_value in zonal.items()
    ]
    if rows_to_insert:
        inserted = (
            supabase.table("climatology_baselines")
            .upsert(rows_to_insert, on_conflict="variable,region_id,month,baseline_period_start,baseline_period_end")
            .execute()
        )
        for row in inserted.data:
            by_region[row["region_id"]] = row

    return by_region


def prorate_climatology_to_pentad(monthly_mm: float, pentad: Pentad) -> float:
    # PRORATE: CHPclim2 is monthly-only. A pentad's "expected" rainfall is
    # approximated as the monthly normal scaled by the pentad's share of the
    # month's days -- a stated simplification, not a true pentadal
    # climatology. Surfaced explicitly in docs/data-sources.md and the
    # methodology page, never hidden behind the anomaly number alone.
    days_in_month = calendar.monthrange(pentad.year, pentad.month)[1]
    pentad_days = (pentad.period_end - pentad.period_start).days + 1
    return monthly_mm * (pentad_days / days_in_month)


def log_run(
    supabase: Client,
    checked_at: str,
    outcome: str,
    resource_filename: str | None = None,
    period_start: str | None = None,
    regions_updated: int | None = None,
    error: str | None = None,
) -> None:
    supabase.table("eo_ingestion_runs").insert(
        {
            "source_id": SOURCE_ID,
            "checked_at": checked_at,
            "resource_filename": resource_filename,
            "period_start": period_start,
            "outcome": outcome,
            "regions_updated": regions_updated,
            "error": error,
        }
    ).execute()


def main() -> int:
    supabase_url = os.environ["SUPABASE_URL"]
    supabase_key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    supabase = create_client(supabase_url, supabase_key)

    checked_at = datetime.now(timezone.utc).isoformat()
    resolved_resource: str | None = None
    resolved_period_start: str | None = None

    try:
        found = find_latest_published_pentad()
        if found is None:
            print("No published CHIRPS pentad found within lookback window.")
            log_run(supabase, checked_at, outcome="no_data_available")
            return 0
        pentad, published_at = found

        resolved_resource = pentad.filename
        resolved_period_start = pentad.period_start.isoformat()

        gdf = load_region_geodataframe(supabase)

        # Diagnostic only -- see compute_district_bboxes' docstring; CHIRPS
        # never clips its own raster by these.
        for country in ENABLED_COUNTRIES:
            if country == "ETH":
                continue
            for name, bbox in compute_district_bboxes(supabase, country):
                print(f"  {country}/{name} district bbox (unused today): {bbox}")

        # Explicit, stored coverage determination for every new demo region
        # -- verified empirically (see ENABLED_COUNTRIES comment above) that
        # CHIRPS's Africa raster covers all three. ETH's existing 100
        # woredas are left alone (never ambiguous, no need to backfill).
        for country in ENABLED_COUNTRIES:
            if country != "ETH":
                mark_source_coverage(supabase, country, "covered")

        existing = (
            supabase.table("chirps_rainfall_readings")
            .select("id", count="exact")
            .eq("period_start", pentad.period_start.isoformat())
            .execute()
        )
        already_cached = existing.count or 0
        if already_cached >= len(gdf):
            supabase.table("chirps_rainfall_readings").update({"last_checked_at": checked_at}).eq(
                "period_start", pentad.period_start.isoformat()
            ).execute()
            print(f"Pentad {pentad.filename} already cached for {already_cached} regions -- skipping download.")
            log_run(
                supabase,
                checked_at,
                outcome="skipped_unchanged",
                resource_filename=resolved_resource,
                period_start=resolved_period_start,
            )
            return 0

        print(f"Downloading {pentad.url} ...")
        raster_path = download_to_temp(pentad.url)
        try:
            rainfall_by_region = compute_zonal_means(gdf, raster_path)
        finally:
            os.remove(raster_path)

        if not rainfall_by_region:
            log_run(
                supabase,
                checked_at,
                outcome="no_data_available",
                resource_filename=resolved_resource,
                period_start=resolved_period_start,
            )
            return 0

        climatology_by_region = ensure_monthly_climatology(supabase, gdf, pentad.month)

        rows = []
        for region_id, rainfall_mm in rainfall_by_region.items():
            baseline = climatology_by_region.get(region_id)
            anomaly_pct = None
            baseline_id = None
            if baseline is not None and baseline["mean_value"]:
                expected_mm = prorate_climatology_to_pentad(baseline["mean_value"], pentad)
                if expected_mm > 0:
                    anomaly_pct = (rainfall_mm / expected_mm - 1) * 100
                baseline_id = baseline["id"]

            rows.append(
                {
                    "region_id": region_id,
                    "period_start": pentad.period_start.isoformat(),
                    "period_end": pentad.period_end.isoformat(),
                    "rainfall_mm": rainfall_mm,
                    "rainfall_anomaly_pct": anomaly_pct,
                    "climatology_baseline_id": baseline_id,
                    "source_file": pentad.filename,
                    "published_at": published_at,
                    "last_checked_at": checked_at,
                }
            )

        supabase.table("chirps_rainfall_readings").upsert(rows, on_conflict="region_id,period_start").execute()

        print(f"Ingested {len(rows)} woreda readings for pentad {pentad.filename}.")
        log_run(
            supabase,
            checked_at,
            outcome="ingested",
            resource_filename=resolved_resource,
            period_start=resolved_period_start,
            regions_updated=len(rows),
        )
        return 0

    except Exception as exc:  # noqa: BLE001 -- top-level job entrypoint, must always log before failing
        print(f"ERROR: {exc}", file=sys.stderr)
        try:
            log_run(
                supabase,
                checked_at,
                outcome="error",
                resource_filename=resolved_resource,
                period_start=resolved_period_start,
                error=str(exc),
            )
        except Exception as log_exc:  # noqa: BLE001 -- a failure writing the error row (e.g. the same Supabase problem that caused exc) must never mask exc or crash with a different, confusing traceback
            print(f"ERROR: also failed to write the error row to eo_ingestion_runs: {log_exc}", file=sys.stderr)
        raise


if __name__ == "__main__":
    sys.exit(main())

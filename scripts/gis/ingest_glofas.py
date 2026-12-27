"""GloFAS river discharge forecast ingestion for Degdeg's flood pathway
(Section N, flood phase 2).

Run by .github/workflows/ingest-glofas.yml on GloFAS's real daily forecast
cadence. Can also be run locally/manually for a one-off proof -- see
scripts/gis/README.md.

Mirrors ingest_chirps.py's/ingest_ndvi.py's shape:
  - idempotent by (region_id, forecast_issued_at) -- unique constraint in the
    DB, upsert-in-place (GloFAS forecasts have no documented revision
    behavior, unlike NDVI -- a new forecast is simply issued daily)
  - every invocation logs one row to eo_ingestion_runs regardless of outcome
  - the heavy GRIB/raster work lives entirely here, off Vercel; the
    TypeScript app (lib/data-sources/glofasObserved.ts) only ever reads the
    cache table this writes

Only riverine woredas (regions.is_riverine) are ever populated -- see
scripts/gis/tag_riverine_woredas.py, which also computes and stores
river_dominant_reach_lon/lat, the point this script samples at.

Extraction method -- 5x5 grid-cell neighborhood max, not a naive point
lookup:
  A river reach's geometric midpoint, sampled against GloFAS's 0.05deg grid,
  can land one cell off the true channel cell (vector geometry doesn't snap
  to the raster grid). Confirmed live during research: Kelafo and Mustahil
  (both real Shabelle-basin woredas with ~180-193 m3/s long-term average
  discharge per HydroRIVERS) returned exactly 0.0 m3/s from a naive
  single-point lookup -- the true channel cell, ~377 m3/s, was one cell away
  in a 5x5 neighborhood print. Fixed by taking the max of the valid
  (non-nodata) cells in a 5x5 window centered on the dominant-reach point,
  not a single pixel. discharge_max_intersecting_cms (computed via a
  polygon zonal max against the whole woreda, not just the neighborhood
  window) is stored as a SECONDARY, audit/comparison-only column -- never
  fed to interpret.ts.

Plausibility check: a data-quality guard against a repeat of the above bug
class (or any other future extraction fault) silently reading as "no flood
risk" instead of surfacing as wrong. Flags discharge_dominant_reach_cms when
it falls far outside a defensible multiple of this woreda's own HydroRIVERS
long-term average (regions.river_max_discharge_cms) -- see
PLAUSIBILITY_LOW_RATIO/PLAUSIBILITY_HIGH_RATIO below for the exact bounds
and their rationale. A flagged row is still stored (for audit) but excluded
from what lib/data-sources/glofasObserved.ts hands to interpret.ts.

Return-period classification: compares discharge_dominant_reach_cms against
this woreda's Degdeg-fitted Gumbel/L-moments thresholds (see
scripts/gis/compute_glofas_thresholds.py, climatology_baselines rows with
variable='glofas_discharge_threshold'). A woreda with no thresholds
computed yet gets a reading with return_period_class left null -- excluded
from the AI-facing signal the same way a plausibility-flagged row is,
never silently treated as "no risk".

Data source (confirmed by direct request before this was written, not
assumed): cems-glofas-forecast dataset, Copernicus Early Warning Data Store
(EWDS -- ewds.climate.copernicus.eu/api, NOT the Climate Data Store, a
distinct API host under the same ECMWF login). Requires a free ECMWF
account + one-time manual licence acceptance for the cems-floods dataset
(see docs/data-sources.md). ECMWF_DATASTORES_KEY / ECMWF_DATASTORES_URL are
auto-discovered by the ecmwf-datastores-client package from the environment.
"""

from __future__ import annotations

import logging
import os
import sys
import tempfile
import time
from datetime import date, datetime, timedelta, timezone

import geopandas as gpd
import rasterio
from ecmwf.datastores import Client as EcmwfClient
from rasterstats import zonal_stats
from supabase import Client, create_client

SOURCE_ID = "glofas-discharge"
THRESHOLD_VARIABLE = "glofas_discharge_threshold"
GLOFAS_DATASET = "cems-glofas-forecast"
# The provider withdrew the floating name "operational" on 10 December 2026, so
# the model version is now stated. Versions 4 and 5 share the same grid and
# river network but give very different discharge at the same point (checked
# 27 December 2026, see docs/data-sources.md): values and thresholds from one
# version must never be compared with the other.
GLOFAS_SYSTEM_VERSION = "version_5_0"
# Only thresholds fitted from the same version's history are ever loaded.
THRESHOLD_SOURCE_ARCHIVE = f"cems-glofas-historical/{GLOFAS_SYSTEM_VERSION}"

# How many days back to probe if today's forecast cycle genuinely isn't
# published yet -- GloFAS's real publish lag after the nominal 00 UTC cycle
# hasn't been empirically pinned down yet the way CHIRPS's/ICPAC's were, so
# this follows the same "probe backwards, don't assume" discipline rather
# than hardcoding an unverified cadence.
MAX_FORECAST_LOOKBACK_DAYS = 3

# A forecast this many days past the date it describes is out of date: the run
# fails so someone looks at it. Keep in step with excludeAfterDays for
# glofas-discharge in lib/data-sources/freshness.ts, which stops the AI using it.
MAX_DAYS_PAST_VALID_DATE = 2
LEADTIME_HOURS = 24

# 5x5 window (2 cells each direction) around the dominant-reach point --
# see module docstring for why a single-point lookup is wrong here.
SNAP_RADIUS_CELLS = 2

# Degrees of margin added around the bounding box of every riverine woreda's
# dominant-reach point before requesting the forecast area -- generous
# relative to the 0.05deg grid and the 5x5 (~0.1deg radius) snap window, so
# no woreda's neighborhood search can fall outside the downloaded raster.
AREA_MARGIN_DEG = 0.5

# Multi-country demo layer (see supabase/migrations/20260922090000_multi_country_regions.sql).
# ETH keeps its existing dynamic bbox, computed above from whatever riverine
# woredas load_riverine_woredas() actually finds -- unchanged.
#
# KEN/UGA/ZAF's per-district bboxes are a LIST, one box per district, NOT one
# combined box per country -- ZAF's two demo districts (Vhembe, on the
# Limpopo/Zimbabwe border, and West Coast, north of Cape Town) are at
# opposite ends of South Africa, so a single bbox spanning both would clip
# most of the country on every run. Each district's box is derived from its
# own ingested boundary geometry (compute_district_bboxes below), not
# hardcoded -- computed fresh each run from whatever
# scripts/gis/ingest_admin_boundaries.py has actually loaded for that
# country, so it can never silently drift from the real polygon extent the
# way a hand-typed constant could.
#
# Reserved for when a HydroRIVERS riverine-tagging pass (mirroring
# scripts/gis/tag_riverine_woredas.py, which today only covers ETH) is run
# for KEN/UGA/ZAF's demo regions. Until then these regions are never marked
# is_riverine, so load_riverine_woredas() structurally finds zero rows for
# them and compute_district_bboxes' output goes unused for any live GloFAS
# request -- GloFAS shows no flood data for the 6 new regions today. Not a
# bug: see the module docstring and this codebase's plausibility-check
# philosophy of never fabricating a signal rather than showing "no data."
ENABLED_COUNTRIES = ["ETH", "KEN", "UGA", "ZAF"]
LEAF_LEVEL = {"ETH": "woreda", "KEN": "admin1", "UGA": "admin2", "ZAF": "admin2"}
DISTRICT_BBOX_MARGIN_DEG = 0.25


def compute_district_bboxes(supabase: Client, country: str) -> list[tuple[str, list[float]]]:
    """Derives one buffered bbox per district in `country` from its actual
    ingested boundary geometry (computed fresh each run, not cached in the
    DB -- cheap enough against a handful of small district polygons that a
    persistent cache would be premature). Returns [] if the country's
    regions haven't been ingested yet (scripts/gis/ingest_admin_boundaries.py
    hasn't been run for it), never a guessed fallback box."""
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
        gdf = gpd.GeoDataFrame.from_features(
            [{"type": "Feature", "geometry": row["geom"], "properties": {}}], crs="EPSG:4326"
        )
        west, south, east, north = gdf.total_bounds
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

# A river's forecast discharge is flagged as implausible relative to its own
# HydroRIVERS long-term average (river_max_discharge_cms) outside this
# range. Bounds are deliberately generous, not tight around 1x:
#   - LOW: the real bug found in research produced an exact 0.0 for rivers
#     averaging ~180 m3/s (ratio 0). 2% of a river's long-term average
#     (river_max_discharge_cms > 5 m3/s, i.e. a real river, not a trickle)
#     is far below any plausible genuine dry-season low, so a reading below
#     it is a strong extraction-fault signal, not a real drought-flow
#     observation.
#   - HIGH: GloFAS's own documented extreme events run a few multiples of
#     long-term average, not 100x -- a reading 100x the average almost
#     certainly reflects a wrong cell/unit rather than a real flood, however
#     extreme.
PLAUSIBILITY_LOW_RATIO = 0.02
PLAUSIBILITY_LOW_FLOOR_CMS = 5.0  # only applied when the river's own average exceeds this
PLAUSIBILITY_HIGH_RATIO = 100.0

# Submit-then-poll, not a single blocking client.retrieve() call, so a
# request that's still queued server-side when the GitHub Actions job's
# budget runs out exits cleanly (outcome="queued", exit 0) instead of the
# job hanging until the workflow's own 30-minute timeout kills it (see
# .github/workflows/ingest-glofas.yml) uncleanly. 20 minutes leaves margin
# inside that 30-minute ceiling for dependency install (~15s, measured) and
# the raster/DB work after a successful download.
FORECAST_POLL_TIMEOUT_SECONDS = 20 * 60
FORECAST_POLL_INTERVAL_SECONDS = 20
FORECAST_TERMINAL_FAILURE_STATUSES = {"failed", "dismissed", "rejected"}


class GlofasStillQueued(Exception):
    """Raised when a submitted request is still non-terminal (accepted/
    running/queued) after FORECAST_POLL_TIMEOUT_SECONDS -- caught
    specifically in main() and logged as outcome="queued", exit 0, NOT
    treated as a failure. A genuine API/data error raises normally and is
    still treated as a real failure (see main()'s except Exception clause)."""


class GlofasUnavailable(Exception):
    """Every forecast cycle in the lookback window was refused or failed. The
    message carries the provider's own reason for each date."""


def failure_reason(remote, status: str) -> str:
    """The provider's explanation for a job that ended in `status`. The client
    only fetches it when asked for results, which raises with the server's
    title, traceback and detail."""
    try:
        remote.results_ready
    except Exception as exc:  # noqa: BLE001 -- the exception IS the explanation
        return f"{status}: {exc}"
    return f"{status}: the provider gave no reason"


def classify_return_period(discharge_cms: float, thresholds: dict[int, float]) -> str | None:
    t2, t5, t20 = thresholds.get(2), thresholds.get(5), thresholds.get(20)
    if t2 is None or t5 is None or t20 is None:
        return None
    if discharge_cms < t2:
        return "below_2yr"
    if discharge_cms < t5:
        return "2yr_5yr"
    if discharge_cms < t20:
        return "5yr_20yr"
    return "above_20yr"


def check_plausibility(discharge_cms: float, river_max_discharge_cms: float | None) -> tuple[bool, str | None]:
    if river_max_discharge_cms is None or river_max_discharge_cms <= 0:
        return False, None
    ratio = discharge_cms / river_max_discharge_cms
    if river_max_discharge_cms > PLAUSIBILITY_LOW_FLOOR_CMS and ratio < PLAUSIBILITY_LOW_RATIO:
        return True, (
            f"discharge {discharge_cms:.2f} m3/s is {ratio * 100:.1f}% of this woreda's HydroRIVERS long-term "
            f"average ({river_max_discharge_cms:.1f} m3/s) -- implausibly low, likely a grid-snap or extraction fault"
        )
    if ratio > PLAUSIBILITY_HIGH_RATIO:
        return True, (
            f"discharge {discharge_cms:.2f} m3/s is {ratio:.1f}x this woreda's HydroRIVERS long-term average "
            f"({river_max_discharge_cms:.1f} m3/s) -- implausibly high, likely a wrong cell/unit rather than a real flood"
        )
    return False, None


def load_riverine_woredas(supabase: Client) -> list[dict]:
    all_rows: list[dict] = []
    for country in ENABLED_COUNTRIES:
        result = (
            supabase.table("regions")
            .select(
                "id,name_en,river_dominant_reach_lon,river_dominant_reach_lat,river_max_discharge_cms,river_max_stream_order"
            )
            .eq("country_iso3", country)
            .eq("level", LEAF_LEVEL[country])
            .eq("is_riverine", True)
            .execute()
        )
        rows = [
            r
            for r in result.data
            if r.get("river_dominant_reach_lon") is not None and r.get("river_dominant_reach_lat") is not None
        ]
        print(f"  {country}: {len(rows)} riverine region(s)")
        all_rows.extend(rows)

    if not all_rows:
        raise RuntimeError(
            "No riverine woredas with a dominant-reach point found -- has scripts/gis/tag_riverine_woredas.py "
            "(post-20260819100000 migration) been run? Note: KEN/UGA/ZAF's demo regions are never riverine-tagged "
            "by that script (it only covers ETH's HydroRIVERS join) -- see compute_district_bboxes above."
        )
    return all_rows


def load_riverine_geodataframe(supabase: Client, region_ids: list[str]) -> gpd.GeoDataFrame:
    # No .eq("level", ...) filter here (unlike the other ingest scripts'
    # geodataframe loaders) -- region_ids already come from
    # load_riverine_woredas' own per-country, per-leaf-level query above, so
    # this just needs to fetch geometry for exactly those ids, whichever
    # country/level they belong to.
    result = (
        supabase.table("regions_geojson")
        .select("id,geom")
        .in_("id", region_ids)
        .execute()
    )
    features = [
        {"type": "Feature", "geometry": r["geom"], "properties": {"id": r["id"]}}
        for r in result.data
        if r.get("geom") is not None
    ]
    return gpd.GeoDataFrame.from_features(features, crs="EPSG:4326")


def load_thresholds(supabase: Client, region_ids: list[str]) -> dict[str, dict[int, float]]:
    result = (
        supabase.table("climatology_baselines")
        .select("region_id,return_period_years,mean_value")
        .eq("variable", THRESHOLD_VARIABLE)
        .eq("source_archive", THRESHOLD_SOURCE_ARCHIVE)
        .in_("region_id", region_ids)
        .execute()
    )
    thresholds: dict[str, dict[int, float]] = {}
    for row in result.data:
        thresholds.setdefault(row["region_id"], {})[row["return_period_years"]] = float(row["mean_value"])
    return thresholds


def compute_area(woredas: list[dict]) -> list[float]:
    lons = [w["river_dominant_reach_lon"] for w in woredas]
    lats = [w["river_dominant_reach_lat"] for w in woredas]
    north = max(lats) + AREA_MARGIN_DEG
    south = min(lats) - AREA_MARGIN_DEG
    west = min(lons) - AREA_MARGIN_DEG
    east = max(lons) + AREA_MARGIN_DEG
    return [north, west, south, east]


def find_latest_available_forecast(client: EcmwfClient, area: list[float]) -> tuple[str, str]:
    """Probes backwards from today's UTC date for the newest forecast cycle
    that's actually available, downloading nothing until a real match is
    found. Returns (grib_path, issued_date_iso). Raises GlofasUnavailable,
    with the provider's reason for each date, if nothing in the lookback
    window could be retrieved.

    Submits then polls, rather than the single blocking client.retrieve() this
    used originally -- retrieve() gives no way to bound how long a single call
    can wait, so a request that's still queued when the CI job's time budget
    runs out would hang until the workflow's own hard timeout killed it
    uncleanly. Polling with an explicit budget lets a still-queued request exit
    cleanly instead (see GlofasStillQueued)."""
    failures: list[str] = []
    candidate = date.today()
    for _ in range(MAX_FORECAST_LOOKBACK_DAYS):
        request = {
            "system_version": GLOFAS_SYSTEM_VERSION,
            "product_type": "control_forecast",
            # forcing and timespan are required since version 5: without them
            # the provider answers MultiAdaptorNoDataError.
            "forcing": "ecmwf_ifs",
            "timespan": "time_mean",
            "variable": "average_river_discharge_in_the_last_24_hours",
            "year": f"{candidate.year:04d}",
            "month": f"{candidate.month:02d}",
            "day": f"{candidate.day:02d}",
            "leadtime_hour": str(LEADTIME_HOURS),
            "data_format": "grib2",
            "download_format": "unarchived",
            "area": area,
        }
        try:
            remote = client.submit(GLOFAS_DATASET, request)
        except Exception as exc:
            # Confirmed live: today's cycle can genuinely not exist yet and
            # the API rejects it with a 400 at submit time (not a queued
            # request that later resolves) -- same "this date's not
            # available, try the previous one" fallback the old
            # client.retrieve()-based code had, just re-added here since
            # switching to submit()+poll for the queued-timeout case above
            # otherwise let this specific failure mode go uncaught.
            failures.append(f"{candidate.isoformat()} submit rejected: {exc}")
            print(f"  {failures[-1]}")
            candidate -= timedelta(days=1)
            continue

        deadline = time.monotonic() + FORECAST_POLL_TIMEOUT_SECONDS

        while True:
            status = remote.status
            if status == "successful":
                fd, path = tempfile.mkstemp(suffix=".grib2")
                os.close(fd)
                remote.download(target=path)
                return path, candidate.isoformat()
            if status in FORECAST_TERMINAL_FAILURE_STATUSES:
                # Try the previous day, but keep the reason. Discarding it made
                # 17 failed runs in December 2026 look like "not published yet".
                failures.append(f"{candidate.isoformat()} request {remote.request_id} {failure_reason(remote, status)}")
                print(f"  {failures[-1]}")
                break
            if time.monotonic() >= deadline:
                raise GlofasStillQueued(
                    f"GloFAS forecast request for {candidate.isoformat()} still '{status}' after "
                    f"{FORECAST_POLL_TIMEOUT_SECONDS}s -- not a failure, just not ready yet this run"
                )
            time.sleep(FORECAST_POLL_INTERVAL_SECONDS)

        candidate -= timedelta(days=1)
    raise GlofasUnavailable("\n".join(failures))


def sample_neighborhood_max(src, band, nodata: float, lon: float, lat: float) -> float | None:
    # src.index() (not a hand-rolled affine inversion) -- validated during
    # research as the correct row/col lookup; requires explicit float()
    # casts on the inputs (numpy-typed coordinates from a prior .interpolate()
    # call raised "only 0-dimensional arrays can be converted to Python
    # scalars" here otherwise -- a real error hit and fixed during research).
    row_idx, col_idx = src.index(float(lon), float(lat))
    r0, r1 = max(0, row_idx - SNAP_RADIUS_CELLS), min(band.shape[0], row_idx + SNAP_RADIUS_CELLS + 1)
    c0, c1 = max(0, col_idx - SNAP_RADIUS_CELLS), min(band.shape[1], col_idx + SNAP_RADIUS_CELLS + 1)
    window = band[r0:r1, c0:c1]
    valid = window[window != nodata]
    return float(valid.max()) if valid.size else None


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


def find_alerts(supabase: Client) -> list[str]:
    """Reasons this run should fail even though it finished cleanly."""
    newest = (
        supabase.table("glofas_discharge_readings")
        .select("valid_date")
        .order("valid_date", desc=True)
        .limit(1)
        .execute()
        .data
    )
    if not newest:
        return ["No GloFAS river forecast is stored at all"]
    days_past = (datetime.now(timezone.utc).date() - date.fromisoformat(newest[0]["valid_date"])).days
    if days_past > MAX_DAYS_PAST_VALID_DATE:
        return [
            f"Newest GloFAS river forecast was for {newest[0]['valid_date']}, {days_past} days ago "
            f"(limit {MAX_DAYS_PAST_VALID_DATE}). Flood assessments are running without river data."
        ]
    return []


def run_ingest(supabase: Client, checked_at: str) -> None:
    # Diagnostic only, not wired into the live GloFAS request below --
    # see compute_district_bboxes' docstring and the ENABLED_COUNTRIES
    # comment above for why (no riverine tagging exists yet for these
    # countries' demo districts, so there's nothing for these boxes to
    # gate). Printed every run so the derived extent is visible in CI
    # logs before it's ever load-bearing.
    for country in ENABLED_COUNTRIES:
        if country == "ETH":
            continue
        for name, bbox in compute_district_bboxes(supabase, country):
            print(f"  {country}/{name} district bbox (unused today): {bbox}")

    woredas = load_riverine_woredas(supabase)
    region_ids = [w["id"] for w in woredas]
    print(f"{len(woredas)} riverine woredas with a dominant-reach point.")

    thresholds_by_region = load_thresholds(supabase, region_ids)
    print(f"Thresholds computed for {len(thresholds_by_region)}/{len(woredas)} woredas so far.")

    gdf = load_riverine_geodataframe(supabase, region_ids)
    area = compute_area(woredas)

    client = EcmwfClient()
    grib_path, issued_date = find_latest_available_forecast(client, area)
    resolved_resource = os.path.basename(grib_path)
    resolved_period_start = issued_date
    valid_date = (date.fromisoformat(issued_date) + timedelta(hours=LEADTIME_HOURS)).isoformat()

    try:
        with rasterio.open(grib_path) as src:
            band = src.read(1)
            nodata = src.nodata if src.nodata is not None else 9999.0

            dominant_by_region: dict[str, float | None] = {}
            for w in woredas:
                dominant_by_region[w["id"]] = sample_neighborhood_max(
                    src, band, nodata, w["river_dominant_reach_lon"], w["river_dominant_reach_lat"]
                )

        # Secondary, audit-only column: true polygon zonal max across
        # every cell the woreda's boundary touches -- a coarser, more
        # inclusive figure than the dominant-reach neighborhood search,
        # never fed to interpret.ts (see glofas_discharge_readings.
        # discharge_max_intersecting_cms's column comment).
        zonal = zonal_stats(gdf.geometry, grib_path, stats=["max"], nodata=nodata, all_touched=True)
        max_intersecting_by_region = {
            region_id: (stat.get("max"))
            for region_id, stat in zip(gdf["id"], zonal)
        }
    finally:
        os.remove(grib_path)

    rows = []
    for w in woredas:
        region_id = w["id"]
        dominant_cms = dominant_by_region.get(region_id)
        if dominant_cms is None:
            continue

        thresholds = thresholds_by_region.get(region_id, {})
        return_period_class = classify_return_period(dominant_cms, thresholds)
        flagged, note = check_plausibility(dominant_cms, w.get("river_max_discharge_cms"))

        rows.append(
            {
                "region_id": region_id,
                "forecast_issued_at": issued_date,
                "leadtime_hours": LEADTIME_HOURS,
                "valid_date": valid_date,
                "discharge_dominant_reach_cms": dominant_cms,
                "discharge_max_intersecting_cms": max_intersecting_by_region.get(region_id),
                "dominant_reach_stream_order": w.get("river_max_stream_order"),
                "return_period_class": return_period_class,
                "threshold_2yr_cms": thresholds.get(2),
                "threshold_5yr_cms": thresholds.get(5),
                "threshold_20yr_cms": thresholds.get(20),
                "plausibility_flag": flagged,
                "plausibility_note": note,
                "source_dataset": f"{GLOFAS_DATASET}/{GLOFAS_SYSTEM_VERSION}",
                "published_at": None,  # GloFAS doesn't expose a distinct publish timestamp per file, unlike CHIRPS/NDVI's HTTP Last-Modified
                "last_checked_at": checked_at,
            }
        )

    if not rows:
        log_run(
            supabase,
            checked_at,
            outcome="no_data_available",
            resource_filename=resolved_resource,
            period_start=resolved_period_start,
        )
        return

    supabase.table("glofas_discharge_readings").upsert(
        rows, on_conflict="region_id,forecast_issued_at"
    ).execute()

    flagged_count = sum(1 for r in rows if r["plausibility_flag"])
    print(
        f"Ingested {len(rows)} woreda readings for forecast issued {issued_date} "
        f"(+{LEADTIME_HOURS}h leadtime, valid {valid_date}) -- {flagged_count} flagged implausible."
    )
    log_run(
        supabase,
        checked_at,
        outcome="ingested",
        resource_filename=resolved_resource,
        period_start=resolved_period_start,
        regions_updated=len(rows),
    )


def main() -> int:
    supabase_url = os.environ["SUPABASE_URL"]
    supabase_key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    supabase = create_client(supabase_url, supabase_key)

    # The provider's own job messages, printed as they arrive. This logger only:
    # turning on logging everywhere would add every HTTP request to the output.
    provider_log = logging.getLogger("ecmwf.datastores")
    provider_log.addHandler(logging.StreamHandler(sys.stdout))
    provider_log.setLevel(logging.INFO)

    checked_at = datetime.now(timezone.utc).isoformat()

    try:
        try:
            run_ingest(supabase, checked_at)
        except GlofasStillQueued as exc:
            # Graceful, not a failure: the request genuinely hasn't cleared the
            # EWDS queue yet within this run's budget. The next scheduled run
            # tries again from scratch (a new daily cycle supersedes the old
            # request anyway).
            print(f"QUEUED: {exc}")
            log_run(supabase, checked_at, outcome="queued", error=str(exc))
        except GlofasUnavailable as exc:
            print(f"::warning::GloFAS returned no forecast for the last {MAX_FORECAST_LOOKBACK_DAYS} days, reasons above")
            log_run(supabase, checked_at, outcome="source_unavailable", error=str(exc))

        alerts = find_alerts(supabase)
        for alert in alerts:
            print(f"::error::{alert}")
        return 1 if alerts else 0

    except Exception as exc:  # noqa: BLE001 -- top-level job entrypoint, must always log before failing
        print(f"ERROR: {exc}", file=sys.stderr)
        try:
            log_run(supabase, checked_at, outcome="error", error=str(exc))
        except Exception as log_exc:  # noqa: BLE001 -- a failure writing the error row (e.g. the same Supabase problem that caused exc) must never mask exc or crash with a different, confusing traceback
            print(f"ERROR: also failed to write the error row to eo_ingestion_runs: {log_exc}", file=sys.stderr)
        raise


if __name__ == "__main__":
    sys.exit(main())

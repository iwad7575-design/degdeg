"""ICPAC Combined Drought Indicator (CDI) ingestion -- ported from the
TypeScript centroid-sampling path (lib/data-sources/icpac.ts's now-removed
ingestIcpacCdi/findLatestResource/sampleCdiForRegions) to this Python/GitHub
Actions pipeline, following the exact pattern established by
scripts/gis/ingest_chirps.py: true polygon zonal statistics instead of a
single centroid-pixel sample, idempotent by period, logs every invocation to
eo_ingestion_runs regardless of outcome.

lib/data-sources/icpac.ts's `icpacSource` DataSource is UNCHANGED -- it only
ever reads the icpac_cdi_readings cache this script writes; it never
downloads or parses anything itself, exactly as before.

Data source: ICPAC (IGAD Climate Prediction and Applications Centre), a
WMO-accredited regional climate centre. No live API -- one GeoTIFF raster per
dekad (10-day period). ICPAC's own file server is tried first; HDX
(Humanitarian Data Exchange) carries the same files a few days later and is
the fallback, both for a dekad the server doesn't list and for a download that
fails. See docs/data-sources.md, including the real-world publish lag.

Nodata handling differs from ingest_chirps.py on purpose, not by oversight:
the ICPAC raster DOES correctly encode its nodata value in GeoTIFF metadata
(confirmed by direct inspection: src.nodata reads `nan`, matching the file's
actual sentinel) -- unlike CHIRPS/CHPclim2, which needed a hardcoded
CHIRPS_NODATA constant because their metadata was silently wrong. Trusting
src.nodata here is deliberate and verified, not an inconsistency.
"""

from __future__ import annotations

import os
import re
import sys
import tempfile
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime

import geopandas as gpd
import rasterio
import requests
from rasterstats import zonal_stats
from supabase import Client, create_client

PORTAL_BASE = "https://droughtwatch.icpac.net/ftp/dekadal/geotif"
PORTAL_FILE_PATTERN = re.compile(r'href="(eadw-cdi-data-\d{4}-\d{2}-(?:01|11|21)\.tif)"')
HDX_DATASET_BASE = "https://data.humdata.org/api/3/action/package_show"
CDI_DATASET_PREFIX = "igad-region-dekadal-combined-drought-indicator-cdi-"
USER_AGENT = "Degdeg/1.0 (climate-health early warning; +https://www.degdegai.com)"
SOURCE_ID = "icpac-cdi"

# Multi-country demo layer (see supabase/migrations/20260922090000_multi_country_regions.sql).
# ICPAC is IGAD's own regional climate centre -- its coverage is East
# Africa/IGAD member states (ETH/KEN/UGA), NOT South Africa. ZAF is
# deliberately excluded from the zonal-stats loop and instead gets an
# explicit source_coverage row of 'source_not_available' (KEN/UGA get an
# explicit 'covered' row the same way -- see mark_source_coverage below), so
# the UI can show "not covered by this source" rather than a blank/no-data
# cell indistinguishable from "not ingested yet."
ENABLED_COUNTRIES = ["ETH", "KEN", "UGA", "ZAF"]
ICPAC_COVERED_COUNTRIES = [c for c in ENABLED_COUNTRIES if c != "ZAF"]
LEAF_LEVEL = {"ETH": "woreda", "KEN": "admin1", "UGA": "admin2", "ZAF": "admin2"}

# Same class of exposure as ingest_chirps.py's HTTP calls (both hit an
# external HTTPS file host with no retry) -- see that script's
# HTTP_RETRY_DELAYS_S comment for the real production failure that
# motivated adding this.
HTTP_RETRY_DELAYS_S = [3, 6]

# One year of dekads: how far back each run looks for gaps.
MAX_DEKADS_CHECKED = 36

CdiClass = str  # "none" | "watch" | "warning" | "alert" | "partial_recovery" | "full_recovery"


def cdi_value_to_class(value: float) -> CdiClass:
    """Port of icpac.ts's cdiValueToClass() -- EADW-CDI-Factsheet scheme.
    Threshold comparisons work identically on a fractional zonal mean as on
    a whole centroid sample, so this logic is unchanged from the TS version."""
    if value <= 0:
        return "none"
    if value <= 3:
        return "watch"
    if value <= 6:
        return "warning"
    if value <= 10:
        return "alert"
    if value <= 12:
        return "partial_recovery"
    return "full_recovery"


@dataclass
class Dekad:
    dekad_start: date
    dekad_end: date


@dataclass
class DekadFile:
    name: str
    # Where to download it, best first.
    urls: list[str]
    # Only HDX's listing gives a date. For the portal it comes from the download.
    hdx_modified: str | None = None


def parse_dekad_from_filename(filename: str) -> Dekad | None:
    """Port of icpac.ts's parseDekadFromFilename(). Each month has exactly 3
    dekads: day 1-10, 11-20, and 21 to the last day of the month."""
    match = re.search(r"(\d{4})-(\d{2})-(\d{2})", filename)
    if not match:
        return None
    year, month, day = (int(g) for g in match.groups())

    import calendar

    if day == 1:
        end = date(year, month, 10)
    elif day == 11:
        end = date(year, month, 20)
    else:
        end = date(year, month, calendar.monthrange(year, month)[1])

    return Dekad(dekad_start=date(year, month, day), dekad_end=end)


def get_with_retry(url: str) -> requests.Response:
    last_error: Exception | None = None
    for delay in [0, *HTTP_RETRY_DELAYS_S]:
        if delay:
            time.sleep(delay)
        try:
            return requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=30)
        except requests.exceptions.RequestException as exc:
            last_error = exc
            print(f"  GET {url} failed ({exc}), {'retrying' if delay != HTTP_RETRY_DELAYS_S[-1] else 'giving up'}...")
    raise RuntimeError(f"GET {url} failed after {len(HTTP_RETRY_DELAYS_S) + 1} attempts") from last_error


def fetch_portal_files(year: int) -> list[str]:
    """File names in one year's folder on ICPAC's own server."""
    url = f"{PORTAL_BASE}/{year}/"
    resp = get_with_retry(url)
    if not resp.ok:
        raise RuntimeError(f"ICPAC portal listing failed ({resp.status_code}) for year {year}")
    names = PORTAL_FILE_PATTERN.findall(resp.text)
    if not names:
        # A folder with no recognisable file means the page changed, which must
        # not pass for "nothing new".
        raise RuntimeError(f"ICPAC portal listed no CDI file for year {year}")
    return names


def fetch_hdx_package(year: int) -> list[dict] | None:
    url = f"{HDX_DATASET_BASE}?id={CDI_DATASET_PREFIX}{year}"
    resp = get_with_retry(url)
    if not resp.ok:
        raise RuntimeError(f"HDX package_show failed ({resp.status_code}) for year {year}")
    body = resp.json()
    if not body.get("success") or not body.get("result"):
        return None
    return body["result"]["resources"]


def list_both_years(fetch: Callable[[int], list]) -> list:
    """Last year is always included: with a publish lag of weeks, files for the
    end of a year appear well into the next one."""
    now = datetime.now(timezone.utc)
    found = []
    for year in (now.year - 1, now.year):
        try:
            found.extend(fetch(year))
        except RuntimeError as exc:
            # In January this year's page may not exist yet. At any other time
            # carrying on would report "no gaps" from an incomplete list.
            if year == now.year and now.month == 1:
                print(f"  {exc}")
                continue
            raise
    return found


def list_resources() -> dict[date, DekadFile]:
    """Every dekad ICPAC's server or HDX has a file for, this year and last,
    keyed by the dekad's start date. One of the two may be down; if both are,
    this fails."""
    files: dict[date, DekadFile] = {}
    errors = []

    try:
        for name in list_both_years(fetch_portal_files):
            dekad = parse_dekad_from_filename(name)
            files[dekad.dekad_start] = DekadFile(name, [f"{PORTAL_BASE}/{dekad.dekad_start.year}/{name}"])
    except RuntimeError as exc:
        errors.append(str(exc))
        print(f"::warning::ICPAC portal unavailable, using HDX only: {exc}")

    try:
        for resource in list_both_years(lambda year: fetch_hdx_package(year) or []):
            dekad = parse_dekad_from_filename(resource["name"])
            if dekad is None:
                continue
            file = files.setdefault(dekad.dekad_start, DekadFile(resource["name"], []))
            file.urls.append(resource.get("download_url") or resource["url"])
            file.hdx_modified = resource.get("last_modified")
    except RuntimeError as exc:
        errors.append(str(exc))
        print(f"::warning::HDX unavailable, using the ICPAC portal only: {exc}")

    if not files:
        raise RuntimeError("No ICPAC CDI file found. " + "; ".join(errors))
    return files


def find_missing_dekads(supabase: Client, available: list[date], region_count: int) -> list[date]:
    """Available dekads that aren't fully cached, newest first. Goes back to the
    oldest cached dekad, no further. Dekads are published in batches (four reached
    HDX on 3 November 2026), so taking only the newest file skips the others for good."""
    oldest = (
        supabase.table("icpac_cdi_readings").select("dekad_start").order("dekad_start").limit(1).execute().data
    )
    if not oldest:
        return [max(available)]
    oldest_cached = date.fromisoformat(oldest[0]["dekad_start"])

    missing = []
    for dekad_start in sorted((d for d in available if d >= oldest_cached), reverse=True)[:MAX_DEKADS_CHECKED]:
        cached = (
            supabase.table("icpac_cdi_readings")
            .select("id", count="exact")
            .eq("dekad_start", dekad_start.isoformat())
            .limit(1)
            .execute()
        )
        if (cached.count or 0) < region_count:
            missing.append(dekad_start)
    return missing


def download_to_temp(url: str) -> tuple[str, str | None]:
    """Returns the file's path and the server's Last-Modified date."""
    last_error: Exception | None = None
    for delay in [0, *HTTP_RETRY_DELAYS_S]:
        if delay:
            time.sleep(delay)
        try:
            resp = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=300)
            resp.raise_for_status()
            # A cut-off GeoTIFF still opens, and only fails (or reads as empty)
            # for the part that is missing.
            expected = resp.headers.get("Content-Length")
            if expected and "Content-Encoding" not in resp.headers and len(resp.content) != int(expected):
                raise requests.exceptions.ConnectionError(f"got {len(resp.content)} of {expected} bytes")
            fd, path = tempfile.mkstemp(suffix=".tif")
            with os.fdopen(fd, "wb") as f:
                f.write(resp.content)
            modified = resp.headers.get("Last-Modified")
            return path, parsedate_to_datetime(modified).isoformat() if modified else None
        except requests.exceptions.RequestException as exc:
            last_error = exc
            print(f"  GET {url} failed ({exc}), {'retrying' if delay != HTTP_RETRY_DELAYS_S[-1] else 'giving up'}...")
    raise RuntimeError(f"GET {url} failed after {len(HTTP_RETRY_DELAYS_S) + 1} attempts") from last_error


def load_region_geodataframe(supabase: Client) -> gpd.GeoDataFrame:
    all_rows: list[dict] = []
    for country in ICPAC_COVERED_COUNTRIES:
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
    return gpd.GeoDataFrame.from_features(features, crs="EPSG:4326")


def mark_source_coverage(supabase: Client, country: str, status: str) -> None:
    """Writes an explicit source_coverage row (status: 'covered' or
    'source_not_available') for every region in `country`, distinct from a
    merely-absent/present icpac_cdi_readings row -- a real stored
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
    with rasterio.open(raster_path) as src:
        nodata = src.nodata  # Confirmed correctly encoded (nan) by direct inspection -- trusted, not hardcoded.

    stats = zonal_stats(
        gdf.geometry,
        raster_path,
        stats=["mean"],
        nodata=nodata,
        geojson_out=False,
        # Same defensive choice as ingest_chirps.py: some woredas are small
        # relative to pixel size. ICPAC's 0.01deg (~1.1km) pixels make this
        # far less likely to matter than CHIRPS's ~5.5km pixels, but applying
        # it uniformly is simpler and safer than reasoning about which
        # sources need it.
        all_touched=True,
    )

    values: dict[str, float] = {}
    for region_id, stat in zip(gdf["id"], stats):
        mean = stat.get("mean")
        if mean is not None:
            values[region_id] = float(mean)
    return values


def measure_resource(gdf: gpd.GeoDataFrame, file: DekadFile) -> tuple[dict[str, float], str | None]:
    """Region means, and when the file was published where it was downloaded from."""
    for url in file.urls:
        print(f"Downloading {url} ...")
        raster_path = None
        try:
            raster_path, modified = download_to_temp(url)
            means = compute_zonal_means(gdf, raster_path)
        # RasterioIOError: the server had a complete response but a broken file,
        # for example one still being uploaded.
        except (RuntimeError, rasterio.errors.RasterioIOError) as exc:
            if url == file.urls[-1]:
                raise
            print(f"::warning::{exc}. Trying the next source.")
            continue
        finally:
            if raster_path:
                os.remove(raster_path)
        return means, modified if url.startswith(PORTAL_BASE) else file.hdx_modified
    raise RuntimeError(f"No download address for {file.name}")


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
    dry_run = "--dry-run" in sys.argv

    supabase_url = os.environ["SUPABASE_URL"]
    supabase_key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    supabase = create_client(supabase_url, supabase_key)

    checked_at = datetime.now(timezone.utc).isoformat()
    resolved_resource: str | None = None
    resolved_period_start: str | None = None

    try:
        if not dry_run:
            # Explicit, stored coverage determination for every new demo
            # region -- ETH's existing 100 woredas are left alone (never
            # ambiguous, no need to backfill). See mark_source_coverage.
            for country in ENABLED_COUNTRIES:
                if country == "ETH":
                    continue
                status = "covered" if country in ICPAC_COVERED_COUNTRIES else "source_not_available"
                mark_source_coverage(supabase, country, status)

        resources = list_resources()
        newest = max(resources)
        gdf = load_region_geodataframe(supabase)

        if dry_run:
            # Print machine-readable output for the comparison script to
            # consume -- never touches the DB.
            import json

            zonal_means, published_at = measure_resource(gdf, resources[newest])
            dekad = parse_dekad_from_filename(resources[newest].name)
            print(
                json.dumps(
                    {
                        "dekad_start": dekad.dekad_start.isoformat(),
                        "dekad_end": dekad.dekad_end.isoformat(),
                        "source_file": resources[newest].name,
                        "published_at": published_at,
                        "zonal_means": zonal_means,
                    }
                )
            )
            return 0

        missing = find_missing_dekads(supabase, list(resources), len(gdf))
        if not missing:
            supabase.table("icpac_cdi_readings").update({"last_checked_at": checked_at}).eq(
                "dekad_start", newest.isoformat()
            ).execute()
            print(f"Newest dekad {resources[newest].name} is cached and there are no gaps.")
            log_run(
                supabase,
                checked_at,
                outcome="skipped_unchanged",
                resource_filename=resources[newest].name,
                period_start=newest.isoformat(),
            )
            return 0

        print(f"{len(missing)} dekad(s) to fetch: {', '.join(d.isoformat() for d in missing)}")
        for dekad_start in missing:
            resource = resources[dekad_start]
            resolved_resource = resource.name
            resolved_period_start = dekad_start.isoformat()
            dekad = parse_dekad_from_filename(resource.name)
            zonal_means, published_at = measure_resource(gdf, resource)
            if zonal_means:
                rows = [
                    {
                        "region_id": region_id,
                        "dekad_start": dekad.dekad_start.isoformat(),
                        "dekad_end": dekad.dekad_end.isoformat(),
                        "cdi_value": cdi_value,
                        "cdi_class": cdi_value_to_class(cdi_value),
                        "source_file": resource.name,
                        "published_at": published_at,
                        "last_checked_at": checked_at,
                    }
                    for region_id, cdi_value in zonal_means.items()
                ]
                supabase.table("icpac_cdi_readings").upsert(rows, on_conflict="region_id,dekad_start").execute()
            print(f"Ingested {len(zonal_means)} region readings for {resource.name}.")
            log_run(
                supabase,
                checked_at,
                outcome="ingested" if zonal_means else "no_data_available",
                resource_filename=resolved_resource,
                period_start=resolved_period_start,
                regions_updated=len(zonal_means),
            )
        return 0

    except Exception as exc:  # noqa: BLE001 -- top-level job entrypoint, must always log before failing
        print(f"ERROR: {exc}", file=sys.stderr)
        if not dry_run:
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

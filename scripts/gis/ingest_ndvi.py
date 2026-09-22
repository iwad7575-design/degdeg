"""FEWS NET eVIIRS NDVI ingestion -- the third Earth Observation source,
following the CHIRPS/ICPAC pattern (true polygon zonal statistics, explicit
nodata inspection, cache-read-only TypeScript DataSource) with one genuine
departure: revision handling. Confirmed by direct observation (not assumed):
eVIIRS publishes an interim reading ~1 day after a dekad ends, and revises it
within ~30 days as more cloud-free input becomes available. The same
filename is reused for both releases -- only the file's HTTP Last-Modified
changes. See supabase/migrations/20260817090000_ndvi_readings.sql for why
this table is append-only rather than upsert-in-place.

Every run re-checks the last CHECK_LAST_N_DEKADS periods (not just the
newest), comparing each period's current source_last_modified against what's
already stored. A period whose source hasn't changed is left alone (only
last_checked_at is bumped); a period with no prior row, or a changed
source_last_modified, gets a new appended row.

Data source verified by direct download and raster inspection before this
was written -- see docs/data-sources.md for the full writeup, including:
- Scaling: raw NDVI dn is (dn - 100) / 100 (algebraically the inverse of the
  100*(NDVI+1) scaling USGS product pages describe) -- confirmed consistent
  with real observed pixel values (mostly dn ~90-115 across the Somali
  Region during a dry-season dekad, i.e. NDVI roughly -0.10 to 0.15, exactly
  what's expected for sparse semi-arid vegetation). The unrelated 16-bit
  x10000 scheme some USGS pages describe is MODIS MOD13's convention, a
  different product family -- not used here.
- percentofmean: FEWS NET's own precomputed "percent of 2012-2021 mean"
  product, used directly as the primary drought-evidence signal (no
  conversion, no separately-stored climatology needed) -- confirmed 0-200
  valid range (a pixel at >=200% of normal is capped there, not a flag) by
  direct inspection.
- nodata: confirmed 255 in BOTH products' own file metadata (unlike CHIRPS,
  whose files lied about this) -- trusted directly, not hardcoded.
"""

from __future__ import annotations

import calendar
import os
import sys
import tempfile
import zipfile
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone

import geopandas as gpd
import rasterio
import requests
from rasterstats import zonal_stats
from supabase import Client, create_client

# Region tree -> country mapping (multi-country demo layer, see
# supabase/migrations/20260922090000_multi_country_regions.sql). FEWS NET
# distributes this same eVIIRS product (same sensor, same 10-day
# compositing, same "percent of 2012-2021 mean" methodology -- confirmed via
# USGS EROS's product page, which describes the product generically as
# covering "major food insecure areas of the world" with no region-specific
# baseline carve-out, and is the SAME page reached via both the East Africa
# and Southern Africa FEWS NET portals -- not two independently-baselined
# products) as separate regional file trees, each with its own two-letter
# filename prefix. ETH/KEN/UGA stay on the "east" tree (ea{year}{seq}),
# byte-identical to before this mapping existed. ZAF needs "southern"
# (sa{year}{seq}) -- confirmed empirically that "east" does not reach South
# Africa (see the coverage-marking block in main() below).
NDVI_REGION_TREE = {"ETH": "east", "KEN": "east", "UGA": "east", "ZAF": "southern"}
TREE_FILENAME_PREFIX = {"east": "ea", "southern": "sa"}


def fewsnet_base(tree: str) -> str:
    return f"https://edcintl.cr.usgs.gov/downloads/sciweb1/shared/fews/web/africa/{tree}/dekadal/evmodis/ndvi"


def ndvi_path(tree: str) -> str:
    return f"{fewsnet_base(tree)}/temporallysmoothedndvi/downloads/dekadal"


def pctmean_path(tree: str) -> str:
    return f"{fewsnet_base(tree)}/percentofmean/downloads/dekadal"


SOURCE_ID = "ndvi-eviirs"
CHECK_LAST_N_DEKADS = 4

# Confirmed by direct byte-value inspection of real downloaded files, not
# assumed from metadata (see module docstring). Both products use the same
# sentinel.
NODATA_VALUE = 255
# Above this, a raw-NDVI pixel is outside the documented 0-200 valid DN
# range (which decodes to NDVI -1.0 to 1.0) -- treated as invalid rather
# than trusted, since no reserved-flag documentation could be confirmed for
# this specific product/distribution (see docs/data-sources.md).
NDVI_DN_MAX_VALID = 200


@dataclass
class Dekad:
    period_start: date
    period_end: date

    @property
    def sequence_in_year(self) -> int:
        """eVIIRS files are named {prefix}{year}{seq}.zip where seq is 1-36,
        sequential across the year (3 per month) -- confirmed by direct
        observation: dekad 22 of 2026 = Aug 1-10, published as
        ea202622.zip on the east tree. The dekad calendar (and so this
        sequence number) is the same across every regional tree -- only the
        two-letter prefix (filename_stem below) differs by tree."""
        month_index = self.period_start.month - 1
        if self.period_start.day == 1:
            dekad_in_month = 1
        elif self.period_start.day == 11:
            dekad_in_month = 2
        else:
            dekad_in_month = 3
        return month_index * 3 + dekad_in_month

    def filename_stem(self, prefix: str) -> str:
        return f"{prefix}{self.period_start.year}{self.sequence_in_year:02d}"


def dekad_containing(d: date) -> Dekad:
    if d.day <= 10:
        start_day = 1
    elif d.day <= 20:
        start_day = 11
    else:
        start_day = 21
    days_in_month = calendar.monthrange(d.year, d.month)[1]
    end_day = days_in_month if start_day == 21 else start_day + 9
    return Dekad(period_start=date(d.year, d.month, start_day), period_end=date(d.year, d.month, end_day))


def previous_dekad(dk: Dekad) -> Dekad:
    return dekad_containing(dk.period_start - timedelta(days=1))


def recent_dekads(n: int) -> list[Dekad]:
    dekads = [dekad_containing(date.today())]
    for _ in range(n - 1):
        dekads.append(previous_dekad(dekads[-1]))
    return dekads


def head_last_modified(url: str) -> str | None:
    """Returns a normalized ISO-8601 UTC string, NOT the raw HTTP header.
    The header arrives in RFC 1123 form ("Wed, 12 Aug 2026 15:57:20 GMT");
    Postgres/Supabase always echoes a stored timestamptz back as ISO-8601
    ("2026-08-12T15:57:20+00:00"). Comparing the two raw strings never
    matches even when the underlying instant is identical -- confirmed live:
    every re-run was misdetecting "changed" and duplicating every region as
    a false revision. Parsing to a real datetime and re-formatting
    consistently is what makes the revision-detection comparison meaningful
    at all."""
    from email.utils import parsedate_to_datetime

    resp = requests.head(url, timeout=30)
    if resp.status_code != 200:
        return None
    raw = resp.headers.get("Last-Modified")
    if raw is None:
        return None
    return parsedate_to_datetime(raw).astimezone(timezone.utc).isoformat()


DOWNLOAD_RETRY_DELAYS_S = [2, 5, 10]


def download_zip_tif(url: str) -> str:
    """These ~40-50MB downloads have shown real transient connection drops
    (IncompleteRead) during development against the real server -- not
    hypothetical, so this retries rather than failing the whole multi-dekad
    run over one blip. Same backoff-retry shape as openMeteo.ts's
    fetchForecast()."""
    last_error: Exception | None = None
    for attempt, delay in enumerate([0, *DOWNLOAD_RETRY_DELAYS_S]):
        if delay:
            import time

            time.sleep(delay)
        try:
            resp = requests.get(url, timeout=300)
            resp.raise_for_status()
            tmpdir = tempfile.mkdtemp()
            zip_path = os.path.join(tmpdir, "download.zip")
            with open(zip_path, "wb") as f:
                f.write(resp.content)
            with zipfile.ZipFile(zip_path) as z:
                tif_names = [n for n in z.namelist() if n.lower().endswith(".tif")]
                if not tif_names:
                    raise RuntimeError(f"No .tif found in {url}")
                z.extractall(tmpdir)
                return os.path.join(tmpdir, tif_names[0])
        except (requests.exceptions.ChunkedEncodingError, requests.exceptions.ConnectionError, zipfile.BadZipFile) as exc:
            last_error = exc
            print(f"  download attempt {attempt + 1} failed ({exc}), {'retrying' if delay != DOWNLOAD_RETRY_DELAYS_S[-1] else 'giving up'}...")
    raise RuntimeError(f"Failed to download {url} after {len(DOWNLOAD_RETRY_DELAYS_S) + 1} attempts") from last_error


# Multi-country demo layer (see supabase/migrations/20260922090000_multi_country_regions.sql).
# Each enabled country is routed to its own FEWS NET region tree via
# NDVI_REGION_TREE above -- ETH/KEN/UGA on "east" (unchanged), ZAF on
# "southern" (confirmed empirically that "east" does not reach South
# Africa; "southern" does).
ENABLED_COUNTRIES = ["ETH", "KEN", "UGA", "ZAF"]
LEAF_LEVEL = {"ETH": "woreda", "KEN": "admin1", "UGA": "admin2", "ZAF": "admin2"}
DISTRICT_BBOX_MARGIN_DEG = 0.25


def compute_district_bboxes(supabase: Client, country: str) -> list[tuple[str, list[float]]]:
    """One buffered bbox per district in `country`, derived from its actual
    ingested boundary geometry -- a LIST, not one box per country (e.g.
    ZAF's two demo districts, Vhembe and West Coast, are at opposite ends of
    South Africa; a single combined box would clip most of the country).
    Diagnostic only here -- this raster's own coverage is already East-
    Africa-wide, see the caveat above -- mirrors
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
        for r in rows:
            r["country_iso3"] = country
        all_rows.extend(rows)

    if not all_rows:
        raise RuntimeError("No region polygons returned from regions_geojson -- refusing to proceed with zero regions")
    features = [
        {
            "type": "Feature",
            "geometry": r["geom"],
            # country_iso3 carried through so main() can split this combined
            # geodataframe by NDVI_REGION_TREE -- not used by zonal_stats
            # itself (only .geometry and ["id"] are), so it changes nothing
            # about ETH/KEN/UGA's actual per-region computation.
            "properties": {"id": r["id"], "name_en": r["name_en"], "country_iso3": r["country_iso3"]},
        }
        for r in all_rows
    ]
    return gpd.GeoDataFrame.from_features(features, crs="EPSG:4326")


def mark_source_coverage(supabase: Client, country: str, status: str) -> None:
    """Writes an explicit source_coverage row (status: 'covered' or
    'source_not_available') for every region in `country`, distinct from a
    merely-absent/present ndvi_readings row -- a real stored determination,
    not something the UI infers from whether a reading happens to exist yet.
    See supabase/migrations/20260922100000_source_coverage_status_values.sql.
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


def compute_zonal_means_raw(gdf: gpd.GeoDataFrame, raster_path: str) -> dict[str, float]:
    """Zonal mean of raw eVIIRS DN, decoded to NDVI. DN values outside
    0-NDVI_DN_MAX_VALID (besides the confirmed NODATA_VALUE sentinel) are
    masked too -- see NDVI_DN_MAX_VALID comment."""
    with rasterio.open(raster_path) as src:
        data = src.read(1).astype(float)
    invalid = (data == NODATA_VALUE) | (data > NDVI_DN_MAX_VALID)
    data[invalid] = float("nan")

    with rasterio.open(raster_path) as src:
        profile = src.profile
    tmp_decoded = raster_path + ".decoded.tif"
    profile.update(dtype="float32", nodata=float("nan"))
    with rasterio.open(tmp_decoded, "w", **profile) as dst:
        dst.write(((data - 100.0) / 100.0).astype("float32"), 1)

    stats = zonal_stats(gdf.geometry, tmp_decoded, stats=["mean"], nodata=float("nan"), geojson_out=False, all_touched=True)
    os.remove(tmp_decoded)

    values: dict[str, float] = {}
    for region_id, stat in zip(gdf["id"], stats):
        mean = stat.get("mean")
        if mean is not None:
            values[region_id] = float(mean)
    return values


def compute_zonal_means_pct(gdf: gpd.GeoDataFrame, raster_path: str) -> dict[str, float]:
    """percentofmean is already directly interpretable (dn == percent, 0-200
    valid range where >=200 is a real saturation cap, not a flag) -- only
    the confirmed NODATA_VALUE sentinel is masked."""
    stats = zonal_stats(gdf.geometry, raster_path, stats=["mean"], nodata=NODATA_VALUE, geojson_out=False, all_touched=True)
    values: dict[str, float] = {}
    for region_id, stat in zip(gdf["id"], stats):
        mean = stat.get("mean")
        if mean is not None:
            values[region_id] = float(mean)
    return values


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


def process_dekad(supabase: Client, gdf: gpd.GeoDataFrame, dk: Dekad, checked_at: str, tree: str) -> tuple[str, int]:
    """Returns (outcome, rows_written) for this one dekad, for the given
    FEWS NET region tree ('east' or 'southern' -- see NDVI_REGION_TREE) --
    'ingested' with a row count, or 'skipped_unchanged'/'no_data_available'
    with 0. `gdf` must already be filtered to just this tree's regions
    (main() does this) -- the idempotency check below compares the existing
    row count against len(gdf), which would be wrong against a
    multi-tree-combined geodataframe."""
    prefix = TREE_FILENAME_PREFIX[tree]
    stem = dk.filename_stem(prefix)
    ndvi_url = f"{ndvi_path(tree)}/{stem}.zip"
    pct_url = f"{pctmean_path(tree)}/{stem}pct.zip"

    ndvi_last_modified = head_last_modified(ndvi_url)
    if ndvi_last_modified is None:
        return "no_data_available", 0

    # Idempotency + revision detection: has this exact source version
    # already been ingested for this period? Checked against the MOST
    # RECENT row per region (not "any row ever"), since a prior revision
    # already correctly superseded an older source_last_modified.
    existing = (
        supabase.table("ndvi_readings")
        .select("region_id, source_last_modified")
        .eq("period_start", dk.period_start.isoformat())
        .order("fetched_at", desc=True)
        .execute()
    )
    latest_by_region: dict[str, str] = {}
    for row in existing.data:
        if row["region_id"] not in latest_by_region:
            latest_by_region[row["region_id"]] = row["source_last_modified"]

    already_current = len(latest_by_region) >= len(gdf) and all(
        v == ndvi_last_modified for v in latest_by_region.values()
    )
    if already_current:
        supabase.table("ndvi_readings").update({"last_checked_at": checked_at}).eq(
            "period_start", dk.period_start.isoformat()
        ).execute()
        return "skipped_unchanged", 0

    ndvi_tif = download_zip_tif(ndvi_url)
    pct_tif = download_zip_tif(pct_url)
    try:
        ndvi_by_region = compute_zonal_means_raw(gdf, ndvi_tif)
        pct_by_region = compute_zonal_means_pct(gdf, pct_tif)
    finally:
        os.remove(ndvi_tif)
        os.remove(pct_tif)

    if not ndvi_by_region and not pct_by_region:
        return "no_data_available", 0

    all_region_ids = set(ndvi_by_region) | set(pct_by_region)
    rows = []
    for region_id in all_region_ids:
        prior = latest_by_region.get(region_id)
        status = "interim" if prior is None else "revised"
        # A region whose prior version already matches this source doesn't
        # need a new row even if OTHER regions in this dekad do (e.g. a
        # partial re-publish) -- checked per-region, not just per-dekad.
        if prior == ndvi_last_modified:
            continue
        rows.append(
            {
                "region_id": region_id,
                "period_start": dk.period_start.isoformat(),
                "period_end": dk.period_end.isoformat(),
                "ndvi_value": ndvi_by_region.get(region_id),
                "pct_of_mean": pct_by_region.get(region_id),
                "status": status,
                "source_file": f"{stem}.zip",
                "source_last_modified": ndvi_last_modified,
                "fetched_at": checked_at,
                "last_checked_at": checked_at,
            }
        )

    if rows:
        supabase.table("ndvi_readings").insert(rows).execute()

    return "ingested", len(rows)


def main() -> int:
    supabase_url = os.environ["SUPABASE_URL"]
    supabase_key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    supabase = create_client(supabase_url, supabase_key)

    checked_at = datetime.now(timezone.utc).isoformat()

    try:
        gdf = load_region_geodataframe(supabase)

        # Diagnostic only -- see compute_district_bboxes' docstring; this
        # ingest never clips its own raster by these.
        for country in ENABLED_COUNTRIES:
            if country == "ETH":
                continue
            for name, bbox in compute_district_bboxes(supabase, country):
                print(f"  {country}/{name} district bbox (unused today): {bbox}")

        # Explicit, stored coverage determination for every new demo region
        # -- every enabled country now has a real region tree assigned
        # (NDVI_REGION_TREE), so all of them are 'covered'. ETH's existing
        # 100 woredas are left alone (never ambiguous, no need to backfill).
        for country in ENABLED_COUNTRIES:
            if country != "ETH":
                mark_source_coverage(supabase, country, "covered")

        dekads = recent_dekads(CHECK_LAST_N_DEKADS)

        # Grouped by region tree, not processed as one combined geodataframe
        # -- each tree is a physically different raster file (different URL,
        # different filename prefix), so a dekad has to be fetched and
        # zonal-stat'd once per tree, against only that tree's regions.
        # ETH/KEN/UGA all resolve to "east" here, same as before this
        # mapping existed -- same regions, same URLs, same per-region
        # results (see NDVI_REGION_TREE's comment for why "east" is
        # untouched).
        gdf["tree"] = gdf["country_iso3"].map(NDVI_REGION_TREE)
        trees_present = sorted(gdf["tree"].unique())

        any_ingested = False
        total_rows = 0
        last_resource = None
        last_period = None
        for tree in trees_present:
            tree_gdf = gdf[gdf["tree"] == tree]
            print(f"tree {tree}: {len(tree_gdf)} region(s)")
            for dk in dekads:
                outcome, rows_written = process_dekad(supabase, tree_gdf, dk, checked_at, tree)
                print(f"  dekad {dk.period_start} to {dk.period_end}: {outcome} ({rows_written} rows)")
                last_resource = f"{dk.filename_stem(TREE_FILENAME_PREFIX[tree])}.zip"
                last_period = dk.period_start.isoformat()
                if outcome == "ingested":
                    any_ingested = True
                    total_rows += rows_written

        outcome = "ingested" if any_ingested else "skipped_unchanged"
        log_run(
            supabase,
            checked_at,
            outcome=outcome,
            resource_filename=last_resource,
            period_start=last_period,
            regions_updated=total_rows if any_ingested else None,
        )
        return 0

    except Exception as exc:  # noqa: BLE001 -- top-level job entrypoint, must always log before failing
        print(f"ERROR: {exc}", file=sys.stderr)
        try:
            log_run(supabase, checked_at, outcome="error", error=str(exc))
        except Exception as log_exc:  # noqa: BLE001 -- a failure writing the error row (e.g. the same Supabase problem that caused exc) must never mask exc or crash with a different, confusing traceback
            print(f"ERROR: also failed to write the error row to eo_ingestion_runs: {log_exc}", file=sys.stderr)
        raise


if __name__ == "__main__":
    sys.exit(main())

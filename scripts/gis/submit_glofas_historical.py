"""One-off: submit the GloFAS-ERA5 historical reanalysis download as
single-year requests (async), for later Gumbel/L-moments threshold fitting
(scripts/gis/compute_glofas_thresholds.py, not yet built -- blocked on these
downloads landing).

NOT scheduled -- run manually, once (or again only if a later re-run is
needed after HydroRIVERS/woreda boundaries change). Mirrors
tag_riverine_woredas.py's "one-off" categorization, not the daily/dekadal
ingest scripts' pattern.

Why single years, not decade blocks: decade blocks were tried first and
rejected -- EWDS enforces a hard per-request "size" cost ceiling, confirmed
directly via client.estimate_costs(): limit 500, where cost = 1 per
requested day across all requested years (365 for 1979, 731 for
1979-1980, ... 4018 for an 11-year 1979-1989 block). A single calendar year
(365-366) fits comfortably under 500; any 2+ year block already exceeds it
(confirmed live: the first decade-block submission attempt failed
immediately with "403 Forbidden ... cost limits exceeded"). So the actual
maximum safe chunk size this API allows is ONE YEAR, not ten -- this
script submits 1979-2026 (48 requests) instead. A full single-year request
was separately confirmed to take ~86 minutes of server-side queue+processing
time end-to-end (a real measured data point, not a guess) before a fast
(~13s) download of a ~29MB result -- i.e. the cost is almost entirely queue
latency, not data volume, which is why submitting all years up front via
async client.submit() (returns immediately, doesn't wait) rather than
requesting them one at a time and blocking is the only practical approach.
Each submitted job's request_id is saved to a manifest so results can be
retrieved later via client.get_remote(request_id), never by resubmitting.

Spatial subsetting: the EWDS "area" parameter is a single rectangular
bounding box (GeographicExtentWidget), not an arbitrary multi-point/polygon
subset -- confirmed from the dataset's own request form, not assumed. The
tightest such box around all 60 riverine woredas' dominant-reach points
(computed the same way as scripts/gis/tag_riverine_woredas.py, +0.5deg
margin) is ~169x147 = ~24,800 grid cells. Splitting into per-zone
sub-bounding-boxes was evaluated and found NOT worthwhile: the 60 points are
spread across 10 of Somali Region's 11 zones (nearly the whole
administrative region), so the sum of 11 tight per-zone boxes (~23,800
cells) barely undercuts the single combined box (~24,800 cells, ~4% smaller)
while multiplying the request count 11x -- not a good trade against queue
latency, and irrelevant now anyway since chunking is driven by the cost
ceiling above, not by grid-cell count. One tight combined bounding box is
used instead.
"""

from __future__ import annotations

import json
import os
import time
from datetime import datetime, timezone

import geopandas as gpd
from ecmwf.datastores import Client
from supabase import create_client

DATASET = "cems-glofas-historical"
# Must be the version ingest_glofas.py forecasts with (GLOFAS_SYSTEM_VERSION).
# The 14 years downloaded in August 2026 (glofas_historical/ and
# glofas_historical_requests.json) are version 4 and can't be used with
# version 5 forecasts, so version 5 has its own folder and manifest.
SYSTEM_VERSION = "version_5_0"
# Version 5 history starts in 1980. 2026 is left out because it is incomplete,
# and thresholds are fitted from each year's highest value.
FIRST_YEAR = 1980
LAST_YEAR = 2025
# Hard EWDS cost ceiling (confirmed via client.estimate_costs(), see module
# docstring): cost = requested days, limit = 500. One calendar year (365-366)
# is the largest chunk that reliably fits.
COST_LIMIT = 500
AREA_MARGIN_DEG = 0.5
# Confirmed live: submitting all 48 years back-to-back (no delay) got every
# single one "rejected" within ~20s of acceptance, even though each request
# individually is well under the cost ceiling -- a burst/concurrency guard,
# not a per-request validation failure (a fresh single request submitted
# alone went accepted -> running -> successful normally). Two full-year
# requests submitted 30s apart both stayed accepted/running with no
# rejection, confirming pacing (not request size) was the actual fix needed.
SUBMIT_DELAY_SECONDS = 30
HYDRORIVERS_URL = "https://data.hydrosheds.org/file/HydroRIVERS/HydroRIVERS_v10_af_shp.zip"
MAJOR_STREAM_ORDER_THRESHOLD = 5
MONTHS = [f"{m:02d}" for m in range(1, 13)]
DAYS = [f"{d:02d}" for d in range(1, 32)]
# Not committed to the repo -- these are ephemeral job-tracking IDs for a
# one-time backfill, not durable app config. Defaults to CWD so a manual run
# from the repo root drops it there for easy discovery; override via the
# GLOFAS_MANIFEST_PATH env var (e.g. to point at a scratch directory).
MANIFEST_PATH = os.environ.get("GLOFAS_MANIFEST_PATH", "glofas_historical_v5_requests.json")


def compute_riverine_bbox(supabase) -> list[float]:
    """Same dominant-reach spatial join as tag_riverine_woredas.py, computed
    fresh here rather than read from regions.river_dominant_reach_lon/lat --
    this script needs to run independently of whether that migration/backfill
    has landed yet. Only the bounding box of the resulting points is used
    here; the points themselves aren't persisted by this script."""
    import tempfile
    import zipfile
    import requests

    woredas = supabase.table("regions_geojson").select("id,geom").eq("level", "woreda").execute().data
    features = [{"type": "Feature", "geometry": w["geom"], "properties": {"id": w["id"]}} for w in woredas if w["geom"]]
    wgdf = gpd.GeoDataFrame.from_features(features, crs="EPSG:4326")

    # GLOFAS_HYDRORIVERS_SHP_PATH: skip the ~108MB download when a shapefile
    # is already available locally (e.g. from a prior run/research pass) --
    # the network fetch itself was observed to stall for 25+ minutes in one
    # real run, unrelated to the actual EWDS submission work this script
    # exists to do.
    cached_shp = os.environ.get("GLOFAS_HYDRORIVERS_SHP_PATH")
    if cached_shp and os.path.exists(cached_shp):
        print(f"Using cached HydroRIVERS shapefile: {cached_shp}")
        rivers = gpd.read_file(cached_shp)
    else:
        resp = requests.get(HYDRORIVERS_URL, timeout=300)
        resp.raise_for_status()
        tmpdir = tempfile.mkdtemp()
        zip_path = os.path.join(tmpdir, "hydrorivers.zip")
        with open(zip_path, "wb") as f:
            f.write(resp.content)
        with zipfile.ZipFile(zip_path) as z:
            z.extractall(tmpdir)
        rivers = gpd.read_file(os.path.join(tmpdir, "HydroRIVERS_v10_af_shp", "HydroRIVERS_v10_af.shp"))

    minx, miny, maxx, maxy = wgdf.total_bounds
    major = rivers.cx[minx:maxx, miny:maxy]
    major = major[major.ORD_STRA >= MAJOR_STREAM_ORDER_THRESHOLD].reset_index(drop=True)

    joined = gpd.sjoin(wgdf, major, how="inner", predicate="intersects").reset_index(drop=True)
    dominant_rows = joined.loc[joined.groupby("id")["ORD_STRA"].idxmax()]
    dominant_geoms = major.geometry.loc[dominant_rows["index_right"]].reset_index(drop=True)
    midpoints = dominant_geoms.interpolate(0.5, normalized=True)

    lons = midpoints.x.tolist()
    lats = midpoints.y.tolist()
    print(f"{len(lons)} riverine woredas' dominant-reach points found.")
    north = max(lats) + AREA_MARGIN_DEG
    south = min(lats) - AREA_MARGIN_DEG
    west = min(lons) - AREA_MARGIN_DEG
    east = max(lons) + AREA_MARGIN_DEG
    return [north, west, south, east]


def main() -> int:
    supabase_url = os.environ["SUPABASE_URL"]
    supabase_key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    supabase = create_client(supabase_url, supabase_key)

    area = compute_riverine_bbox(supabase)
    print(f"Requesting area (N, W, S, E): {area}")

    # Resumable: a year already present in the manifest AND not known-rejected
    # is skipped rather than resubmitted -- request IDs are precious, each one
    # represents real queue time already spent. A rejected entry (see
    # SUBMIT_DELAY_SECONDS above -- the burst-submission bug that rejected
    # all 48 in the first real run) is retried, since "rejected" means it
    # never actually entered the processing queue at all.
    manifest: list[dict] = []
    if os.path.exists(MANIFEST_PATH):
        with open(MANIFEST_PATH) as f:
            manifest = json.load(f)
    other_versions = [e["year"] for e in manifest if e.get("system_version") != SYSTEM_VERSION]
    if other_versions:
        print(f"{MANIFEST_PATH} holds years that are not {SYSTEM_VERSION}: {other_versions}. Use a separate manifest per version.")
        return 1
    manifest = [e for e in manifest if e.get("status") != "rejected"]
    already_submitted = {entry["year"] for entry in manifest}

    client = Client()
    submitted_this_run = 0

    for year in range(FIRST_YEAR, LAST_YEAR + 1):
        year_str = str(year)
        if year_str in already_submitted:
            print(f"{year_str}: already submitted ({[e for e in manifest if e['year'] == year_str][0]['request_id']}), skipping")
            continue

        if submitted_this_run > 0:
            # Confirmed live: firing requests back-to-back with no delay
            # triggers a burst rejection -- only skip the delay before the
            # very first submission of THIS run.
            time.sleep(SUBMIT_DELAY_SECONDS)

        request = {
            "system_version": SYSTEM_VERSION,
            "hydrological_model": "lisflood",
            "product_type": "consolidated",
            "timespan": "time_mean",
            "variable": "average_river_discharge_in_the_last_24_hours",
            "year": [year_str],
            "month": MONTHS,
            "day": DAYS,
            "data_format": "grib2",
            "download_format": "unarchived",
            "area": area,
        }
        print(f"Submitting {year_str}...")
        remote = client.submit(DATASET, request)
        entry = {
            "year": year_str,
            "system_version": SYSTEM_VERSION,
            "request_id": remote.request_id,
            "submitted_at": datetime.now(timezone.utc).isoformat(),
            "area": area,
        }
        manifest.append(entry)
        submitted_this_run += 1
        # Written after EVERY submission, not just at the end -- a crash or
        # interrupt partway through must not lose already-spent queue time.
        with open(MANIFEST_PATH, "w") as f:
            json.dump(manifest, f, indent=2)
        print(f"  request_id: {remote.request_id}")

    print(f"\n{len(manifest)}/{LAST_YEAR - FIRST_YEAR + 1} years submitted. Manifest: {os.path.abspath(MANIFEST_PATH)}")
    print("Retrieve later with scripts/gis/fetch_glofas_historical.py -- do not resubmit.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""One-off riverine tagging (Section N flood work, step 1) -- NOT a scheduled
job, unlike every other script in this directory. The river network doesn't
move; this is run once (and re-run only if the woreda polygons themselves
change, e.g. a boundary correction), writing durable columns onto `regions`
rather than a time-series cache table.

Data: HydroSHEDS/HydroRIVERS v1.0 Africa (Lehner & Grill 2013), confirmed
live at a plain HTTPS URL, no account needed:
  https://data.hydrosheds.org/file/HydroRIVERS/HydroRIVERS_v10_af_shp.zip
Licence requires attribution (see regions.river_data_source).

Method, and why it's NOT what was first tried:
- "Major river" = Strahler stream order (ORD_STRA) >= 5. Chosen empirically
  from the real distribution of orders actually present over the Somali
  Region (order tops out at 7 here; order >=5 reaches carry a modeled
  long-term average discharge in the tens-to-hundreds of m3/s, plausible
  for the Shabelle/Genale-Dawa mainstems, not minor tributaries).
- Basin naming (Shabelle/Fafan/Genale/other) is NOT derived from
  HydroRIVERS' own MAIN_RIV field or a NEXT_DOWN downstream flow trace --
  both were tried first and rejected. MAIN_RIV groups reaches far more
  coarsely than "one named river" (nearly the whole region shared one
  MAIN_RIV id). Tracing NEXT_DOWN downstream produced a hydrologically
  implausible result: it showed almost every zone's major reaches as
  "flow-connected" to BOTH the Shabelle and the Genale-Dawa/Jubba system,
  which are documented as separate, non-confluent rivers -- meaning
  HydroSHEDS' simplified global routing model isn't reliable for this
  specific question at this resolution. Instead, basin identity comes from
  the woreda's own administrative zone: Ethiopia's Somali Region zones are
  themselves named after these rivers ("Shabelle" zone, "Fafan" zone), and
  "Liban" zone is where Dolo Ado -- well-documented as sitting on the
  Genale-Dawa river -- is located. A major reach in any OTHER zone is
  labeled "other" (a major river is present, but which named river it is
  was not confidently determined), never guessed.
"""

from __future__ import annotations

import os
import tempfile
import zipfile
from datetime import datetime, timezone

import geopandas as gpd
import requests
from supabase import Client, create_client

HYDRORIVERS_URL = "https://data.hydrosheds.org/file/HydroRIVERS/HydroRIVERS_v10_af_shp.zip"
MAJOR_STREAM_ORDER_THRESHOLD = 5
ZONE_TO_BASIN = {"Shabelle": "shabelle", "Fafan": "fafan", "Liban": "genale"}
RIVER_DATA_SOURCE = "HydroSHEDS / HydroRIVERS v1.0 (Lehner & Grill 2013), data.hydrosheds.org"


def download_hydrorivers() -> str:
    # Optional: skip the ~108MB download when a shapefile is already
    # available locally (e.g. from a prior run this session) -- same
    # convenience as scripts/gis/submit_glofas_historical.py's identical
    # override. Not used by default; this script normally fetches fresh.
    cached = os.environ.get("GLOFAS_HYDRORIVERS_SHP_PATH")
    if cached and os.path.exists(cached):
        return cached
    resp = requests.get(HYDRORIVERS_URL, timeout=300)
    resp.raise_for_status()
    tmpdir = tempfile.mkdtemp()
    zip_path = os.path.join(tmpdir, "hydrorivers.zip")
    with open(zip_path, "wb") as f:
        f.write(resp.content)
    with zipfile.ZipFile(zip_path) as z:
        z.extractall(tmpdir)
    return os.path.join(tmpdir, "HydroRIVERS_v10_af_shp", "HydroRIVERS_v10_af.shp")


def load_woreda_geodataframe(supabase: Client) -> gpd.GeoDataFrame:
    woredas = supabase.table("regions_geojson").select("id,name_en,parent_id,geom").eq("level", "woreda").execute().data
    zones = {z["id"]: z["name_en"] for z in supabase.table("regions").select("id,name_en").eq("level", "zone").execute().data}

    features = []
    for w in woredas:
        if w["geom"] is None:
            continue
        features.append(
            {
                "type": "Feature",
                "geometry": w["geom"],
                "properties": {"id": w["id"], "name_en": w["name_en"], "zone": zones.get(w["parent_id"])},
            }
        )
    if not features:
        raise RuntimeError("No woreda polygons returned -- refusing to proceed with zero regions")
    return gpd.GeoDataFrame.from_features(features, crs="EPSG:4326")


def main() -> int:
    supabase_url = os.environ["SUPABASE_URL"]
    supabase_key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    supabase = create_client(supabase_url, supabase_key)

    print("Loading woreda polygons...")
    wgdf = load_woreda_geodataframe(supabase)
    print(f"  {len(wgdf)} woredas")

    print(f"Downloading HydroRIVERS Africa from {HYDRORIVERS_URL} ...")
    rivers_path = download_hydrorivers()
    rivers = gpd.read_file(rivers_path)
    print(f"  {len(rivers)} reaches (continent-wide)")

    minx, miny, maxx, maxy = wgdf.total_bounds
    rivers_clip = rivers.cx[minx:maxx, miny:maxy]
    major = rivers_clip[rivers_clip.ORD_STRA >= MAJOR_STREAM_ORDER_THRESHOLD]
    print(f"  {len(major)} major reaches (ORD_STRA >= {MAJOR_STREAM_ORDER_THRESHOLD}) in the woreda bounding box")

    # reset_index: sjoin's result keeps wgdf's original (left) index, repeated
    # once per intersecting reach -- NOT unique. groupby(...).idxmax() below
    # returns those (non-unique) index labels, and joined.loc[...] on a
    # non-unique index returns EVERY row sharing that label, not just the
    # one row idxmax actually picked (confirmed live: produced 1194
    # "dominant reach" rows instead of the correct ~60, one per riverine
    # woreda, before this reset was added). agg() below is unaffected by
    # this (a plain groupby-aggregate, not a .loc lookup) but reset here too
    # for consistency, since both are derived from the same joined frame.
    joined = gpd.sjoin(wgdf, major, how="inner", predicate="intersects").reset_index(drop=True)
    agg = joined.groupby("id").agg(
        river_max_stream_order=("ORD_STRA", "max"),
        river_max_discharge_cms=("DIS_AV_CMS", "max"),
        zone=("zone", "first"),
    )

    # Dominant-reach sample point for GloFAS extraction (added alongside the
    # original riverine columns, see
    # supabase/migrations/20260819100000_glofas_dominant_reach_point.sql).
    #
    # SECOND real bug found here (2026-08-20, investigating why Bokh/Danod/
    # Gashamo/Galhamur's GloFAS readings kept coming back near-zero): HydroRIVERS
    # breaks a single conceptual river into MANY short segments between
    # confluences/bends -- a woreda can have dozens of reaches tied at the
    # same max ORD_STRA (confirmed live: Bokh alone has ~30). The original
    # `idxmax()` on ORD_STRA breaks that tie by arbitrary join order, not
    # anything hydrologically meaningful, and then took the midpoint of the
    # WINNING reach's FULL geometry -- which can extend beyond the woreda
    # polygon that "selected" it (confirmed live: several of Bokh's own
    # candidate reaches had their full-geometry midpoint fall OUTSIDE Bokh's
    # polygon entirely). Investigation also showed this did NOT explain
    # Bokh/Danod's specific near-zero readings -- their selected points were
    # already safely inside their own polygons, and the "0.0" values were
    # corroborated by real CHIRPS rainfall deficits (-59% to -100% anomaly)
    # for those exact woredas, i.e. genuine dry-season low flow, not a
    # placement bug for those two specifically. But the underlying selection
    # method was still fixable and worth fixing regardless: ties at the max
    # ORD_STRA are now broken by the LONGEST clipped-to-polygon segment
    # (a meaningful, stable tiebreak instead of arbitrary join order), and
    # the sample point is the midpoint of that CLIPPED segment, not the full
    # unclipped reach -- guaranteeing the point can never fall outside the
    # woreda whose polygon selected it.
    reach_geoms = major.geometry.loc[joined["index_right"]].reset_index(drop=True)
    poly_geoms = joined.geometry.reset_index(drop=True)
    clipped_geoms = reach_geoms.intersection(poly_geoms)
    joined = joined.assign(_clipped_length=clipped_geoms.length)

    max_order_per_woreda = joined.groupby("id")["ORD_STRA"].transform("max")
    at_max_order = joined[joined["ORD_STRA"] == max_order_per_woreda]
    dominant_idx = at_max_order.groupby("id")["_clipped_length"].idxmax()
    dominant_rows = joined.loc[dominant_idx]
    dominant_clipped_geoms = clipped_geoms.loc[dominant_idx].reset_index(drop=True)
    dominant_midpoints = dominant_clipped_geoms.interpolate(0.5, normalized=True)
    dominant_points = {
        region_id: (float(pt.x), float(pt.y))
        for region_id, pt in zip(dominant_rows["id"], dominant_midpoints)
    }

    computed_at = datetime.now(timezone.utc).isoformat()
    riverine_count = 0
    for region_id in wgdf["id"]:
        if region_id in agg.index:
            a = agg.loc[region_id]
            lon, lat = dominant_points[region_id]
            row = {
                "is_riverine": True,
                "river_basin": ZONE_TO_BASIN.get(a["zone"], "other"),
                "river_max_stream_order": int(a["river_max_stream_order"]),
                "river_max_discharge_cms": float(a["river_max_discharge_cms"]),
                "river_dominant_reach_lon": lon,
                "river_dominant_reach_lat": lat,
                "river_data_source": RIVER_DATA_SOURCE,
                "river_data_computed_at": computed_at,
            }
            riverine_count += 1
        else:
            row = {
                "is_riverine": False,
                "river_basin": None,
                "river_max_stream_order": None,
                "river_max_discharge_cms": None,
                "river_dominant_reach_lon": None,
                "river_dominant_reach_lat": None,
                "river_data_source": RIVER_DATA_SOURCE,
                "river_data_computed_at": computed_at,
            }
        supabase.table("regions").update(row).eq("id", region_id).execute()

    print(f"Done: {riverine_count}/{len(wgdf)} woredas tagged riverine.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

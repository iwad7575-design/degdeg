"""On-demand + scheduled snapshot of Fafan Zone's 14 woredas, for the seed
study's pilot-site selection and pre-deployment baseline record.

Two distinct outputs, for two distinct purposes:
  1. docs/fafan-snapshots/{date}.md -- a full dated table (riverine status,
     drought/flood hazard level+confidence, latest NDVI, latest CHIRPS
     anomaly, GloFAS status) for all 14 woredas. One per calendar day this
     script runs. This is the durable "before" record the seed study needs
     -- reconstructing it later from raw tables would lose exactly the
     point-in-time snapshot a baseline is supposed to be.
  2. docs/fafan-snapshots/babile-harawo-divergence-log.md -- an APPENDED
     log tracking whether Babile's and Harawo's CHIRPS rainfall anomalies
     keep diverging from the rest of Fafan Zone (both were sharply negative
     while every other Fafan woreda was strongly positive, in the first
     observed pentad -- see docs/data-sources.md). Appends a new row only
     when CHIRPS has actually published a NEW pentad since the last logged
     row (CHIRPS itself is pentadal, not daily -- running this script daily
     would otherwise just duplicate the same reading every day it hasn't
     changed, obscuring rather than revealing the real trend).

Both are git-committed (not gitignored) -- unlike the ephemeral GloFAS
historical-download manifest/GRIBs, these ARE the record the seed study
depends on citing.

Run manually any time via `python scripts/gis/fafan_snapshot.py`, or
scheduled daily via .github/workflows/fafan-snapshot.yml (which commits the
output back to the repo).
"""

from __future__ import annotations

import os
import sys
from datetime import date, datetime, timezone

from supabase import Client, create_client

ZONE_NAME = "Fafan"
SNAPSHOT_DIR = os.path.join("docs", "fafan-snapshots")
DIVERGENCE_LOG_PATH = os.path.join(SNAPSHOT_DIR, "babile-harawo-divergence-log.md")
DIVERGENCE_WOREDAS = ["Babile (SM)", "Harawo"]


def load_zone_woredas(supabase: Client) -> list[dict]:
    zone = supabase.table("regions").select("id,name_en").eq("level", "zone").ilike("name_en", ZONE_NAME).execute().data
    if not zone:
        raise RuntimeError(f"No zone found matching '{ZONE_NAME}'")
    zone_id = zone[0]["id"]

    woredas = (
        supabase.table("regions")
        .select("id,name_en,is_riverine,river_basin,river_max_stream_order")
        .eq("level", "woreda")
        .eq("parent_id", zone_id)
        .execute()
        .data
    )
    woredas.sort(key=lambda w: w["name_en"])
    return woredas


def latest_by_region(rows: list[dict], date_field: str) -> dict[str, dict]:
    """Rows must already be sorted so the first occurrence per region_id is
    the latest -- callers order by date_field desc before calling this."""
    out: dict[str, dict] = {}
    for row in rows:
        out.setdefault(row["region_id"], row)
    return out


def gather_snapshot(supabase: Client) -> tuple[list[dict], dict]:
    woredas = load_zone_woredas(supabase)
    ids = [w["id"] for w in woredas]

    hazards = supabase.table("latest_hazard_states").select("region_id,hazard,level,confidence").in_("region_id", ids).execute().data
    hazard_by_region: dict[str, dict] = {}
    for h in hazards:
        hazard_by_region.setdefault(h["region_id"], {})[h["hazard"]] = h

    ndvi = (
        supabase.table("ndvi_readings")
        .select("region_id,period_start,pct_of_mean")
        .in_("region_id", ids)
        .order("period_start", desc=True)
        .execute()
        .data
    )
    ndvi_by_region = latest_by_region(ndvi, "period_start")

    chirps = (
        supabase.table("chirps_rainfall_readings")
        .select("region_id,period_start,period_end,rainfall_anomaly_pct")
        .in_("region_id", ids)
        .order("period_start", desc=True)
        .execute()
        .data
    )
    chirps_by_region = latest_by_region(chirps, "period_start")

    glofas = (
        supabase.table("glofas_discharge_readings")
        .select("region_id,forecast_issued_at,discharge_dominant_reach_cms,plausibility_flag")
        .in_("region_id", ids)
        .order("forecast_issued_at", desc=True)
        .execute()
        .data
    )
    glofas_by_region = latest_by_region(glofas, "forecast_issued_at")

    rows = []
    for w in woredas:
        rid = w["id"]
        h = hazard_by_region.get(rid, {})
        drought = h.get("drought")
        flood = h.get("flood")
        n = ndvi_by_region.get(rid)
        c = chirps_by_region.get(rid)
        g = glofas_by_region.get(rid)

        rows.append(
            {
                "name": w["name_en"],
                "is_riverine": w["is_riverine"],
                "river_basin": w["river_basin"],
                "stream_order": w["river_max_stream_order"],
                "drought_level": drought["level"] if drought else None,
                "drought_confidence": drought["confidence"] if drought else None,
                "flood_level": flood["level"] if flood else None,
                "flood_confidence": flood["confidence"] if flood else None,
                "ndvi_pct": n["pct_of_mean"] if n and n.get("pct_of_mean") is not None else None,
                "ndvi_period": n["period_start"] if n else None,
                "chirps_anomaly_pct": c["rainfall_anomaly_pct"] if c and c.get("rainfall_anomaly_pct") is not None else None,
                "chirps_period_start": c["period_start"] if c else None,
                "chirps_period_end": c["period_end"] if c else None,
                "glofas_cms": g["discharge_dominant_reach_cms"] if g else None,
                "glofas_flagged": g["plausibility_flag"] if g else None,
                "glofas_date": g["forecast_issued_at"] if g else None,
            }
        )

    meta = {"generated_at": datetime.now(timezone.utc).isoformat()}
    return rows, meta


def render_snapshot_markdown(rows: list[dict], meta: dict) -> str:
    lines = [
        f"# Fafan Zone snapshot — {date.today().isoformat()}",
        "",
        f"Generated {meta['generated_at']} by `scripts/gis/fafan_snapshot.py`. Pre-deployment baseline / pilot-site-selection record for the seed study.",
        "",
        "| Woreda | Riverine | Basin | Order | Drought | Flood | NDVI | CHIRPS anomaly | GloFAS |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        riverine = "Yes" if r["is_riverine"] else "No"
        drought = f"{r['drought_level']}/{r['drought_confidence']}" if r["drought_level"] else "n/a"
        flood = f"{r['flood_level']}/{r['flood_confidence']}" if r["flood_level"] else "n/a"
        ndvi = f"{r['ndvi_pct']:.0f}% ({r['ndvi_period']})" if r["ndvi_pct"] is not None else "n/a"
        chirps = (
            f"{r['chirps_anomaly_pct']:+.0f}% ({r['chirps_period_start']} to {r['chirps_period_end']})"
            if r["chirps_anomaly_pct"] is not None
            else "n/a"
        )
        if r["glofas_cms"] is not None:
            status = "FLAGGED" if r["glofas_flagged"] else "usable"
            glofas = f"{r['glofas_cms']:.2f} m³/s ({r['glofas_date']}) — {status}"
        else:
            glofas = "—"
        lines.append(
            f"| {r['name']} | {riverine} | {r['river_basin'] or '—'} | {r['stream_order'] or '—'} | "
            f"{drought} | {flood} | {ndvi} | {chirps} | {glofas} |"
        )
    lines.append("")
    return "\n".join(lines)


def update_divergence_log(rows: list[dict]) -> bool:
    """Appends a row to the divergence log only when CHIRPS has published a
    NEW pentad since the last logged one. Returns True if a row was
    appended, False if this pentad was already logged (no-op)."""
    by_name = {r["name"]: r for r in rows}
    tracked = [by_name[name] for name in DIVERGENCE_WOREDAS if name in by_name]
    if len(tracked) != len(DIVERGENCE_WOREDAS):
        missing = set(DIVERGENCE_WOREDAS) - set(by_name)
        raise RuntimeError(f"Divergence-tracked woreda(s) not found in Fafan Zone: {missing}")

    others = [r for r in rows if r["name"] not in DIVERGENCE_WOREDAS and r["chirps_anomaly_pct"] is not None]
    others_mean = sum(r["chirps_anomaly_pct"] for r in others) / len(others) if others else None

    current_period = tracked[0]["chirps_period_start"]
    if current_period is None:
        return False

    if os.path.exists(DIVERGENCE_LOG_PATH):
        with open(DIVERGENCE_LOG_PATH) as f:
            existing = f.read()
    else:
        existing = (
            "# Babile / Harawo CHIRPS rainfall-anomaly divergence log\n\n"
            "Tracks whether Babile's and Harawo's rainfall anomalies keep diverging from the rest of "
            "Fafan Zone (both were sharply negative while the other 12 woredas were strongly positive in "
            "the first observed pentad, 2026-08-11 to 2026-08-15 — see docs/data-sources.md). "
            "A new row is appended only when CHIRPS publishes a new pentad, not once per calendar day.\n\n"
            "| Pentad | Babile anomaly | Harawo anomaly | Rest-of-zone mean | Still diverging? |\n"
            "|---|---|---|---|---|\n"
        )

    if f"| {current_period} " in existing:
        return False  # this pentad is already logged

    babile = by_name.get("Babile (SM)")
    harawo = by_name.get("Harawo")
    babile_val = babile["chirps_anomaly_pct"] if babile else None
    harawo_val = harawo["chirps_anomaly_pct"] if harawo else None

    diverging = (
        babile_val is not None
        and harawo_val is not None
        and others_mean is not None
        and babile_val < 0
        and harawo_val < 0
        and others_mean > 0
    )

    babile_str = f"{babile_val:+.0f}%" if babile_val is not None else "n/a"
    harawo_str = f"{harawo_val:+.0f}%" if harawo_val is not None else "n/a"
    others_str = f"{others_mean:+.0f}%" if others_mean is not None else "n/a"
    row = f"| {current_period} | {babile_str} | {harawo_str} | {others_str} | {'YES' if diverging else 'no'} |\n"

    with open(DIVERGENCE_LOG_PATH, "w") as f:
        f.write(existing + row)
    return True


def main() -> int:
    supabase_url = os.environ["SUPABASE_URL"]
    supabase_key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    supabase = create_client(supabase_url, supabase_key)

    os.makedirs(SNAPSHOT_DIR, exist_ok=True)

    rows, meta = gather_snapshot(supabase)

    snapshot_path = os.path.join(SNAPSHOT_DIR, f"{date.today().isoformat()}.md")
    with open(snapshot_path, "w") as f:
        f.write(render_snapshot_markdown(rows, meta))
    print(f"Wrote {snapshot_path}")

    appended = update_divergence_log(rows)
    print(f"Divergence log: {'appended new pentad row' if appended else 'no new pentad since last entry, unchanged'}")

    return 0


if __name__ == "__main__":
    sys.exit(main())

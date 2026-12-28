"""Download the GloFAS version 5 river history (1980-2025), one year at a time,
for fitting flood return-period thresholds later. Run by hand, not scheduled.

Submits one year, waits for it, downloads and checks it, then moves to the
next. The provider rejects accounts that queue several requests at once: in
August 2026 only 14 of 48 years survived a run that submitted on a timer. A
single year is also the most one request can hold (cost limit 500 days).

Resumable: stop it at any time and run it again. The manifest records each
request as soon as it is submitted, so a restart picks up the waiting request
instead of queueing a new one. Finished years are never requested again. Don't
run two copies at once.

Do not fit thresholds until --status reports every year complete.

  python scripts/gis/submit_glofas_historical.py            download what is missing
  python scripts/gis/submit_glofas_historical.py --status   progress only, no requests

Env: ECMWF_DATASTORES_URL and ECMWF_DATASTORES_KEY; SUPABASE_URL and
SUPABASE_SERVICE_ROLE_KEY for the first run only (to find the reach points).
Optional: GLOFAS_MANIFEST_PATH, GLOFAS_HISTORICAL_DIR, and GLOFAS_FIRST_YEAR to
fetch only the later years (.github/workflows/download-glofas-history.yml).
"""

from __future__ import annotations

import calendar
import json
import os
import sys
import time
from datetime import datetime, timezone

DATASET = "cems-glofas-historical"
# Must be the version ingest_glofas.py forecasts with (GLOFAS_SYSTEM_VERSION).
# The 14 years downloaded in August 2026 (glofas_historical/ and
# glofas_historical_requests.json) are version 4 and can't be used with
# version 5 forecasts, so version 5 has its own folder and manifest.
SYSTEM_VERSION = "version_5_0"
# Version 5 history starts in 1980. 2026 is left out because it is incomplete,
# and thresholds are fitted from each year's highest value.
FIRST_YEAR = int(os.environ.get("GLOFAS_FIRST_YEAR", 1980))
LAST_YEAR = 2025
AREA_MARGIN_DEG = 0.5
POLL_SECONDS = 30
MAX_ATTEMPTS = 5
FINISHED_BADLY = ("failed", "rejected", "dismissed")
MANIFEST_PATH = os.environ.get("GLOFAS_MANIFEST_PATH", "glofas_historical_v5_requests.json")
DOWNLOAD_DIR = os.environ.get("GLOFAS_HISTORICAL_DIR", "glofas_historical_v5")


def say(message: str) -> None:
    print(f"{datetime.now(timezone.utc):%Y-%m-%d %H:%M:%S}Z  {message}", flush=True)


def load_manifest() -> list[dict]:
    if not os.path.exists(MANIFEST_PATH):
        return []
    with open(MANIFEST_PATH) as f:
        manifest = json.load(f)
    others = [e["year"] for e in manifest if e.get("system_version") != SYSTEM_VERSION]
    if others:
        raise SystemExit(f"{MANIFEST_PATH} holds years that are not {SYSTEM_VERSION}: {others}. Use one manifest per version.")
    return manifest


def save_manifest(manifest: list[dict]) -> None:
    # Written beside the real file, then swapped in, so stopping the script
    # mid-write can't lose the request IDs.
    with open(MANIFEST_PATH + ".tmp", "w") as f:
        json.dump(manifest, f, indent=2)
    os.replace(MANIFEST_PATH + ".tmp", MANIFEST_PATH)


def is_done(entry: dict) -> bool:
    return bool(entry.get("downloaded_path")) and os.path.exists(entry["downloaded_path"])


def report(manifest: list[dict]) -> bool:
    """Prints progress. True once every year is downloaded and checked."""
    total = LAST_YEAR - FIRST_YEAR + 1
    done = [e for e in manifest if is_done(e)]
    minutes = [e["minutes"] for e in done if e.get("minutes")]
    line = f"{len(done)}/{total} years complete"
    if minutes and len(done) < total:
        average = sum(minutes) / len(minutes)
        line += f", {average:.0f} min a year on average, about {average * (total - len(done)) / 60:.1f} h left"
    say(line)
    return len(done) == total


def reach_point_area() -> list[float]:
    """One box around every riverine woreda's stored reach point, plus a margin."""
    from supabase import create_client

    supabase = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_ROLE_KEY"])
    rows = (
        supabase.table("regions")
        .select("river_dominant_reach_lon,river_dominant_reach_lat")
        .eq("is_riverine", True)
        .not_.is_("river_dominant_reach_lon", "null")
        .execute()
        .data
    )
    if not rows:
        raise SystemExit("No riverine woredas with a reach point.")
    lons = [r["river_dominant_reach_lon"] for r in rows]
    lats = [r["river_dominant_reach_lat"] for r in rows]
    return [max(lats) + AREA_MARGIN_DEG, min(lons) - AREA_MARGIN_DEG, min(lats) - AREA_MARGIN_DEG, max(lons) + AREA_MARGIN_DEG]


def check_file(path: str, year: int) -> str | None:
    """What is wrong with a downloaded year, or None. A year with missing days
    could be missing its flood peak, which would quietly lower a threshold."""
    import rasterio

    expected = 366 if calendar.isleap(year) else 365
    try:
        with rasterio.open(path) as src:
            if src.count != expected:
                return f"{src.count} days, expected {expected}"
            src.read(src.count)
    except Exception as exc:  # noqa: BLE001 -- any unreadable file is a bad file
        return f"unreadable: {exc}"
    return None


def failure_reason(remote, status: str) -> str:
    # Never print the remote object itself: its text includes the access key.
    try:
        remote.results_ready
    except Exception as exc:  # noqa: BLE001 -- the exception is the explanation
        return f"{status}: {exc}"
    return status


def fetch_year(client, manifest: list[dict], year: int, area: list[float]) -> str | None:
    """One attempt at one year. Returns None once it is downloaded and checked,
    otherwise the reason it failed."""
    entry = next((e for e in manifest if e["year"] == str(year)), None)
    if entry is None:
        remote = client.submit(
            DATASET,
            {
                "system_version": SYSTEM_VERSION,
                "hydrological_model": "lisflood",
                "product_type": "consolidated",
                "timespan": "time_mean",
                "variable": "average_river_discharge_in_the_last_24_hours",
                "year": [str(year)],
                "month": [f"{m:02d}" for m in range(1, 13)],
                "day": [f"{d:02d}" for d in range(1, 32)],
                "data_format": "grib2",
                "download_format": "unarchived",
                "area": area,
            },
        )
        entry = {
            "year": str(year),
            "system_version": SYSTEM_VERSION,
            "request_id": remote.request_id,
            "submitted_at": datetime.now(timezone.utc).isoformat(),
            "area": area,
        }
        manifest.append(entry)
        save_manifest(manifest)
        say(f"{year}: submitted, request {remote.request_id}")
    else:
        remote = client.get_remote(entry["request_id"])
        say(f"{year}: picking up request {entry['request_id']}")

    last_status = None
    while (status := remote.status) != "successful":
        if status in FINISHED_BADLY:
            reason = failure_reason(remote, status)
            manifest.remove(entry)  # the next attempt submits a new request
            save_manifest(manifest)
            return reason
        if status != last_status:
            say(f"{year}: {status}")
            last_status = status
        time.sleep(POLL_SECONDS)

    os.makedirs(DOWNLOAD_DIR, exist_ok=True)
    target = os.path.join(DOWNLOAD_DIR, f"glofas_historical_v5_{year}.grib2")
    partial = target + ".part"
    if os.path.exists(partial):
        os.remove(partial)
    remote.download(target=partial)
    problem = check_file(partial, year)
    if problem:
        os.remove(partial)
        manifest.remove(entry)
        save_manifest(manifest)
        return problem
    os.replace(partial, target)
    entry["downloaded_path"] = target
    entry["completed_at"] = datetime.now(timezone.utc).isoformat()
    entry["minutes"] = round((datetime.now(timezone.utc) - datetime.fromisoformat(entry["submitted_at"])).total_seconds() / 60, 1)
    save_manifest(manifest)
    say(f"{year}: done in {entry['minutes']} min, {os.path.getsize(target) / 1e6:.0f} MB")
    return None


def main() -> int:
    manifest = load_manifest()
    if "--status" in sys.argv:
        return 0 if report(manifest) else 2

    from ecmwf.datastores import Client

    # Every year must cover the same box, so a resumed run reuses the first one.
    area = manifest[0]["area"] if manifest else reach_point_area()
    say(f"Area (N, W, S, E): {area}")
    client = Client()

    given_up = []
    for year in range(FIRST_YEAR, LAST_YEAR + 1):
        if any(e["year"] == str(year) and is_done(e) for e in manifest):
            continue
        for attempt in range(1, MAX_ATTEMPTS + 1):
            try:
                problem = fetch_year(client, manifest, year, area)
            except Exception as exc:  # noqa: BLE001 -- a dropped connection must not end a run that takes days
                problem = f"{type(exc).__name__}: {exc}"
            if problem is None:
                break
            say(f"{year}: attempt {attempt}/{MAX_ATTEMPTS} failed, {problem}")
            time.sleep(60 * attempt)
        else:
            given_up.append(year)
        report(manifest)

    if given_up:
        say(f"Not downloaded: {given_up}. Run again to retry them.")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

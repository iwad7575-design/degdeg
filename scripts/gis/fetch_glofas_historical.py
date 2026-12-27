"""One-off: check on and download the results of the single-year GloFAS-
ERA5 historical requests submitted by scripts/gis/submit_glofas_historical.py
-- reads their request_ids from the manifest and retrieves by ID
(client.get_remote()), never resubmits.

Safe to run repeatedly: a year whose GRIB is already downloaded (recorded in
the manifest as "downloaded_path") is skipped. A year whose job isn't ready
yet is reported and left for a later run. Downloaded files are NOT deleted
by this script -- scripts/gis/compute_glofas_thresholds.py (not yet built)
consumes them from wherever GLOFAS_HISTORICAL_DIR points.

Usage: python scripts/gis/fetch_glofas_historical.py
Env: GLOFAS_MANIFEST_PATH (default: glofas_historical_v5_requests.json, must
match what submit_glofas_historical.py used), GLOFAS_HISTORICAL_DIR (default:
glofas_historical_v5/, where downloaded GRIBs land, one per year).
"""

from __future__ import annotations

import json
import os

from ecmwf.datastores import Client

MANIFEST_PATH = os.environ.get("GLOFAS_MANIFEST_PATH", "glofas_historical_v5_requests.json")
DOWNLOAD_DIR = os.environ.get("GLOFAS_HISTORICAL_DIR", "glofas_historical_v5")
# Same as submit_glofas_historical.py: never put two model versions in one folder.
SYSTEM_VERSION = "version_5_0"


def main() -> int:
    if not os.path.exists(MANIFEST_PATH):
        print(f"No manifest at {MANIFEST_PATH} -- run submit_glofas_historical.py first.")
        return 1

    with open(MANIFEST_PATH) as f:
        manifest = json.load(f)

    other_versions = [e["year"] for e in manifest if e.get("system_version") != SYSTEM_VERSION]
    if other_versions:
        print(f"{MANIFEST_PATH} holds years that are not {SYSTEM_VERSION}: {other_versions}. Nothing downloaded.")
        return 1

    os.makedirs(DOWNLOAD_DIR, exist_ok=True)
    client = Client()

    ready, not_ready, failed, already_done = 0, 0, 0, 0

    for entry in manifest:
        year = entry["year"]
        target = os.path.join(DOWNLOAD_DIR, f"glofas_historical_{year}.grib2")

        if entry.get("downloaded_path") and os.path.exists(entry["downloaded_path"]):
            already_done += 1
            continue

        remote = client.get_remote(entry["request_id"])
        status = remote.status

        if status == "successful":
            print(f"{year}: ready, downloading to {target} ...")
            remote.download(target=target)
            entry["downloaded_path"] = target
            ready += 1
        elif status in ("failed", "dismissed", "rejected"):
            # NEVER print `remote` or `remote.error` directly -- remote.error
            # is a bound method (not a value), and both its repr() and the
            # Remote object's own repr() include the client's auth headers
            # (confirmed live: this leaked the ECMWF token into session
            # output once already). Pull only the plain-dict reply's own
            # message fields, which contain no credentials.
            reply = remote.reply if isinstance(remote.reply, dict) else {}
            message = reply.get("message") or reply.get("title") or status
            print(f"{year}: FAILED (request_id {entry['request_id']}) -- {message}")
            entry["status"] = status
            failed += 1
        else:
            print(f"{year}: not ready yet ({status})")
            not_ready += 1

    with open(MANIFEST_PATH, "w") as f:
        json.dump(manifest, f, indent=2)

    print(
        f"\n{already_done} already downloaded, {ready} newly downloaded, "
        f"{not_ready} still pending, {failed} failed. Re-run later to pick up more."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

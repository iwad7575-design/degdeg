"""One-off: exports the full public.regions table to a local CSV, as a
rollback safety net before running a schema migration against it. Not part
of the scheduled ingest pipeline -- run manually, once, immediately before a
risky migration.

Dumps every column as-is (geom included, serialized as its GeoJSON dict --
confirmed this Supabase project's PostgREST already returns geometry
columns as GeoJSON directly, not WKB) so a restore can re-insert every row
via the existing upsert_region_geom/upsert_region_admin RPCs' p_geojson
parameter without any reprocessing.
"""

from __future__ import annotations

import csv
import json
import os
import sys
from datetime import datetime, timezone


def load_env_local() -> dict[str, str]:
    env: dict[str, str] = {}
    with open(".env.local", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env[k] = v.strip().strip('"')
    return env


def main() -> int:
    env = load_env_local()
    supabase_url = env.get("NEXT_PUBLIC_SUPABASE_URL")
    supabase_key = env.get("SUPABASE_SERVICE_ROLE_KEY")
    if not supabase_url or not supabase_key:
        print("ERROR: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not found in .env.local", file=sys.stderr)
        return 1

    from supabase import create_client

    supabase = create_client(supabase_url, supabase_key)

    # regions is currently ~100 rows -- one page is plenty, but paginate
    # defensively anyway rather than assuming PostgREST's default row cap
    # never applies.
    all_rows: list[dict] = []
    page_size = 1000
    offset = 0
    while True:
        result = supabase.table("regions").select("*").range(offset, offset + page_size - 1).execute()
        rows = result.data
        all_rows.extend(rows)
        if len(rows) < page_size:
            break
        offset += page_size

    if not all_rows:
        print("ERROR: regions returned zero rows -- refusing to write an empty backup", file=sys.stderr)
        return 1

    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "backups")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, f"regions_backup_{timestamp}.csv")

    fieldnames = list(all_rows[0].keys())
    with open(out_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for row in all_rows:
            serialized = {k: (json.dumps(v) if isinstance(v, (dict, list)) else v) for k, v in row.items()}
            writer.writerow(serialized)

    print(f"Backed up {len(all_rows)} regions rows to {out_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""General-purpose admin-boundary ingest for the multi-country demo layer
(Kenya/Uganda/South Africa districts alongside the existing 100 Ethiopian
woredas -- see supabase/migrations/20260922090000_multi_country_regions.sql).

Unlike scripts/seed-regions.ts (which seeds the ETH region/zone/woreda
hierarchy from three separate admin-level files and is never re-run for a
new country), this is a single-country, single-admin-level, named-subset
tool: point it at ONE GeoJSON file, ONE country, ONE admin level, and a
short list of district names to pull out of that file. Deliberately does
NOT download anything -- the operator supplies the file (see the top-level
task description this was written against: HDX/GADM-style admin boundary
GeoJSONs have no single stable/guessable URL, same reasoning as
seed-regions.ts's own doc comment).

Idempotent on (country_iso3, name_en) via the upsert_region_admin RPC's
`on conflict` -- re-running with the same file/country/names updates
geometry/admin_level in place rather than duplicating rows, and never
touches rules_status on an already-existing row (a re-run must not silently
reset a region a human has since marked operational).

Usage:
  python scripts/gis/ingest_admin_boundaries.py \\
    --geojson ./data/ken_adm1.geojson \\
    --country KEN \\
    --level admin1 \\
    --admin-level ADM1 \\
    --names "Garissa,Tana River" \\
    --name-field ADM1_EN

--level is the normalized, cross-country tier stored in regions.level (see
the migration's check constraint: 'admin1'/'admin2' for non-ETH countries).
--admin-level is the free-text, country-specific label stored in
regions.admin_level purely for display (e.g. "ADM1", "County").
--name-field is tried first; if absent on a feature, a small set of common
GeoJSON schema variants (ADM1_EN/NAME_1/shapeName/name, mirroring
seed-regions.ts's own NAME_KEYS fallback list) is tried next.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from typing import Any

from supabase import Client, create_client

# Fallback candidate keys, tried in order after --name-field, covering the
# common admin-boundary GeoJSON schema variants seen across HDX/GADM/
# geoBoundaries exports -- same fallback idea as seed-regions.ts's NAME_KEYS.
NAME_FIELD_FALLBACKS = ["NAME_1", "NAME_2", "shapeName", "name", "NAME"]


def load_geojson(path: str) -> dict[str, Any]:
    if path.startswith("http://") or path.startswith("https://"):
        raise ValueError(
            "ingest_admin_boundaries.py does not download files -- pass a local path to a file you already have."
        )
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def feature_name(feature: dict[str, Any], name_field: str) -> str | None:
    props = feature.get("properties") or {}
    for key in [name_field, *NAME_FIELD_FALLBACKS]:
        value = props.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--geojson", required=True, help="Local path to an admin-boundary GeoJSON FeatureCollection.")
    parser.add_argument("--country", required=True, help="ISO 3166-1 alpha-3, e.g. KEN.")
    parser.add_argument(
        "--level",
        required=True,
        choices=["admin1", "admin2"],
        help="Normalized tier stored in regions.level (must match the DB check constraint).",
    )
    parser.add_argument("--admin-level", required=True, help='Free-text display label stored in regions.admin_level, e.g. "ADM1".')
    parser.add_argument("--names", required=True, help="Comma-separated district names to match, e.g. \"Garissa,Tana River\".")
    parser.add_argument("--name-field", required=True, help="GeoJSON feature property key to match names against, e.g. ADM1_EN.")
    args = parser.parse_args()

    wanted_names = [n.strip() for n in args.names.split(",") if n.strip()]
    if not wanted_names:
        print("ERROR: --names produced no usable district names.", file=sys.stderr)
        return 1

    supabase_url = os.environ["SUPABASE_URL"]
    supabase_key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    supabase: Client = create_client(supabase_url, supabase_key)

    collection = load_geojson(args.geojson)
    features = collection.get("features", [])
    if not features:
        print(f"ERROR: {args.geojson} has no features.", file=sys.stderr)
        return 1

    by_name: dict[str, dict[str, Any]] = {}
    for feature in features:
        name = feature_name(feature, args.name_field)
        if name:
            by_name[name.lower()] = feature

    matched = 0
    missing: list[str] = []
    for wanted in wanted_names:
        feature = by_name.get(wanted.lower())
        if feature is None:
            missing.append(wanted)
            continue

        name_en = feature_name(feature, args.name_field) or wanted
        result = supabase.rpc(
            "upsert_region_admin",
            {
                "p_country_iso3": args.country,
                "p_name_en": name_en,
                # No translation available for non-ETH names -- same
                # placeholder-with-English pattern seed-regions.ts already
                # uses for zone/woreda names lacking a Somali field.
                "p_name_so": name_en,
                "p_level": args.level,
                "p_admin_level": args.admin_level,
                "p_geojson": feature["geometry"],
            },
        ).execute()
        region_id = result.data
        print(f"  upserted {args.country}/{name_en} -> {region_id}")
        matched += 1

    if missing:
        print(
            f"ERROR: {len(missing)} requested name(s) not found in {args.geojson} "
            f"(checked --name-field={args.name_field!r} plus fallbacks {NAME_FIELD_FALLBACKS}): {missing}",
            file=sys.stderr,
        )
        print(
            "Refusing to report success on a partial ingest -- check the name spelling against the file's actual properties.",
            file=sys.stderr,
        )
        return 1

    print(f"Done: {matched}/{len(wanted_names)} {args.country} {args.level} region(s) upserted.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

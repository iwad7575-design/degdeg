import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { maxLevel, type HazardLevel, type HazardType } from "@/lib/hazard-levels";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { NotConfigured } from "@/components/NotConfigured";
import type { WoredaProperties } from "@/components/dashboard/HazardMap";

type RegionGeoJsonRow = {
  id: string;
  name_so: string;
  name_en: string;
  parent_id: string | null;
  geom: GeoJSON.Polygon | GeoJSON.MultiPolygon | null;
};

type ZoneRow = {
  id: string;
  name_so: string;
  name_en: string;
};

type LatestHazardRow = {
  region_id: string;
  hazard: HazardType;
  level: HazardLevel;
};

export default async function DashboardPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const [supabase, user] = await Promise.all([createClient(), getCurrentUser()]);

  const [
    { data: regions },
    { data: zones },
    { data: hazardStates },
    { data: latest },
    { count: reviewQueuePendingCount },
  ] = await Promise.all([
    supabase
      .from("regions_geojson")
      .select("id, name_so, name_en, parent_id, geom")
      .eq("level", "woreda"),
    supabase.from("regions").select("id, name_so, name_en").eq("level", "zone"),
    supabase.from("latest_hazard_states").select("region_id, hazard, level"),
    supabase
      .from("latest_hazard_states")
      .select("created_at")
      .order("created_at", { ascending: false })
      .limit(1),
    // review_queue_admin_only means non-admins (including anonymous) get 0
    // here via RLS, not an error -- the nav badge is admin-only anyway.
    supabase.from("review_queue").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);

  const zoneById = new Map(((zones ?? []) as ZoneRow[]).map((z) => [z.id, z]));
  const latestCreatedAt = (latest as { created_at: string }[] | null)?.[0]?.created_at ?? null;

  // Per-hazard breakdown (not just the combined max) so the map hover
  // tooltip can show "Drought: Warning, Flood: Watch" when a woreda has
  // both, rather than only the single collapsed severity the choropleth
  // fill color represents.
  const hazardLevelsByRegion = new Map<string, Partial<Record<HazardType, HazardLevel>>>();
  for (const row of (hazardStates ?? []) as LatestHazardRow[]) {
    const existing = hazardLevelsByRegion.get(row.region_id) ?? {};
    existing[row.hazard] = row.level;
    hazardLevelsByRegion.set(row.region_id, existing);
  }

  const features: GeoJSON.Feature<
    GeoJSON.Polygon | GeoJSON.MultiPolygon,
    WoredaProperties
  >[] = ((regions ?? []) as RegionGeoJsonRow[])
    .filter((region) => region.geom !== null)
    .map((region, index) => {
      const byHazard = hazardLevelsByRegion.get(region.id) ?? {};
      const zone = region.parent_id ? zoneById.get(region.parent_id) : undefined;
      return {
        type: "Feature",
        // Required for MapLibre's setFeatureState (map hover highlight) --
        // must be a plain feature-level id, not nested under properties.
        // Deliberately the array INDEX, not region.id: MapLibre transfers
        // tiled GeoJSON features from its worker to the main thread as
        // protobuf vector tiles (@maplibre/vt-pbf), whose `id` field is a
        // varint (numbers only). A UUID string survives that as
        // `parseInt(uuid, 10)`, which stops at the first non-digit
        // character -- so most of our (hex-leading) region.id UUIDs
        // collapsed to the same few small ints or NaN, and hovering one
        // woreda highlighted every other woreda sharing that collided id
        // (confirmed against production data: 100 real UUIDs collapsed to
        // 51 distinct coerced ids, 40 of them landing on NaN alone). The
        // real UUID is unaffected and still carried in properties.region_id
        // below for the click handler / region lookups; this id exists
        // purely so feature-state hover matching is unambiguous.
        id: index,
        geometry: region.geom as GeoJSON.Polygon | GeoJSON.MultiPolygon,
        properties: {
          region_id: region.id,
          name_so: region.name_so,
          name_en: region.name_en,
          zone_so: zone?.name_so ?? null,
          zone_en: zone?.name_en ?? null,
          level: maxLevel(Object.values(byHazard)),
          droughtLevel: byHazard.drought ?? null,
          floodLevel: byHazard.flood ?? null,
        },
      };
    });

  const data: GeoJSON.FeatureCollection<
    GeoJSON.Polygon | GeoJSON.MultiPolygon,
    WoredaProperties
  > = { type: "FeatureCollection", features };

  return (
    <DashboardShell
      data={data}
      user={user}
      lastUpdated={latestCreatedAt}
      reviewQueuePendingCount={reviewQueuePendingCount ?? 0}
    />
  );
}

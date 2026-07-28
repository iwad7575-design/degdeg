import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { maxLevel, type HazardLevel } from "@/lib/hazard-levels";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { NotConfigured } from "@/components/NotConfigured";
import type { WoredaProperties } from "@/components/dashboard/HazardMap";

type RegionGeoJsonRow = {
  id: string;
  name_so: string;
  name_en: string;
  geom: GeoJSON.Polygon | GeoJSON.MultiPolygon | null;
};

type LatestHazardRow = {
  region_id: string;
  hazard: "drought" | "flood";
  level: HazardLevel;
};

export default async function DashboardPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const [supabase, user] = await Promise.all([createClient(), getCurrentUser()]);

  const [{ data: regions }, { data: hazardStates }] = await Promise.all([
    supabase
      .from("regions_geojson")
      .select("id, name_so, name_en, geom")
      .eq("level", "woreda"),
    supabase.from("latest_hazard_states").select("region_id, hazard, level"),
  ]);

  const levelsByRegion = new Map<string, HazardLevel[]>();
  for (const row of (hazardStates ?? []) as LatestHazardRow[]) {
    const existing = levelsByRegion.get(row.region_id) ?? [];
    existing.push(row.level);
    levelsByRegion.set(row.region_id, existing);
  }

  const features: GeoJSON.Feature<
    GeoJSON.Polygon | GeoJSON.MultiPolygon,
    WoredaProperties
  >[] = ((regions ?? []) as RegionGeoJsonRow[])
    .filter((region) => region.geom !== null)
    .map((region) => ({
      type: "Feature",
      geometry: region.geom as GeoJSON.Polygon | GeoJSON.MultiPolygon,
      properties: {
        region_id: region.id,
        name_so: region.name_so,
        name_en: region.name_en,
        level: maxLevel(levelsByRegion.get(region.id) ?? []),
      },
    }));

  const data: GeoJSON.FeatureCollection<
    GeoJSON.Polygon | GeoJSON.MultiPolygon,
    WoredaProperties
  > = { type: "FeatureCollection", features };

  return <DashboardShell data={data} user={user} />;
}

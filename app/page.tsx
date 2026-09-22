import { LandingPage } from "@/components/landing/LandingPage";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { maxLevel, type HazardLevel, type HazardType } from "@/lib/hazard-levels";
import type { WoredaProperties } from "@/components/dashboard/HazardMap";

export const metadata = {
  title: "Degdeg — AI Climate-Health Early Warning | Piloted in Somali Region, Built for Ethiopia",
  description:
    "Degdeg turns open climate forecasts into anticipated health impacts and plain-Somali advisories — first deployed across 100 woredas in Ethiopia's Somali Region, built to scale nationally. Developed by the AHRI AI Innovation Lab.",
};

type RegionGeoJsonRow = {
  id: string;
  name_so: string;
  name_en: string;
  geom: GeoJSON.Polygon | GeoJSON.MultiPolygon | null;
};

type LatestHazardRow = {
  region_id: string;
  hazard: HazardType;
  level: HazardLevel;
};

type PreviewFeatureCollection = GeoJSON.FeatureCollection<
  GeoJSON.Polygon | GeoJSON.MultiPolygon,
  WoredaProperties
>;

export default async function HomePage() {
  // Deliberately resilient to a not-yet-configured Supabase project: the
  // landing page is a static pitch and should render even before the demo
  // is live. Just treat the visitor as signed out, with no live stats/map
  // preview, rather than showing NotConfigured.
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);

  let previewMapData: PreviewFeatureCollection | null = null;
  let woredaCount: number | null = null;
  let updatedHoursAgo: number | null = null;
  let hasPublishedOutlook = false;

  const [user] = await Promise.all([
    configured ? getCurrentUser() : Promise.resolve(null),
    // Cheap existence check only -- the landing page's Weekly Outlook
    // section is hidden entirely until at least one bulletin is published,
    // so a visitor is never sent to /outlooks before it has real content
    // (see app/outlooks/page.tsx's own empty-state handling for the
    // defense-in-depth case of someone navigating there directly).
    (async () => {
      if (!configured) return;
      const supabase = await createClient();
      const { count } = await supabase
        .from("weekly_outlooks")
        .select("id", { count: "exact", head: true })
        .not("published_at", "is", null);
      hasPublishedOutlook = (count ?? 0) > 0;
    })(),
    (async () => {
      if (!configured) return;
      const supabase = await createClient();

      // Built independently from app/dashboard/page.tsx (not imported/shared)
      // so this landing-page-only pass can't regress the dashboard -- the
      // underlying reads are the same public views, just re-fetched here.
      const [{ data: regions }, { data: hazardStates }, { count }, { data: latest }] =
        await Promise.all([
          supabase
            .from("regions_geojson")
            .select("id, name_so, name_en, geom")
            .eq("level", "woreda"),
          supabase.from("latest_hazard_states").select("region_id, hazard, level"),
          supabase.from("regions").select("id", { count: "exact", head: true }).eq("level", "woreda"),
          supabase
            .from("latest_hazard_states")
            .select("created_at")
            .order("created_at", { ascending: false })
            .limit(1),
        ]);

      woredaCount = count ?? null;

      const latestCreatedAt = (latest as { created_at: string }[] | null)?.[0]?.created_at;
      if (latestCreatedAt) {
        updatedHoursAgo = Math.max(
          0,
          Math.round((Date.now() - new Date(latestCreatedAt).getTime()) / 3_600_000),
        );
      }

      const hazardLevelsByRegion = new Map<string, Partial<Record<HazardType, HazardLevel>>>();
      for (const row of (hazardStates ?? []) as LatestHazardRow[]) {
        const existing = hazardLevelsByRegion.get(row.region_id) ?? {};
        existing[row.hazard] = row.level;
        hazardLevelsByRegion.set(row.region_id, existing);
      }

      const features = ((regions ?? []) as RegionGeoJsonRow[])
        .filter((region) => region.geom !== null)
        .map((region, index) => {
          const byHazard = hazardLevelsByRegion.get(region.id) ?? {};
          return {
            type: "Feature" as const,
            // Numeric surrogate id, same convention as the dashboard (a UUID
            // string breaks MapLibre's feature-state via lossy parseInt
            // coercion in its protobuf tile transport -- see
            // app/dashboard/page.tsx). This preview is non-interactive and
            // never calls setFeatureState, but keeping the same id shape
            // costs nothing and avoids reintroducing that bug if hover is
            // ever enabled here later.
            id: index,
            geometry: region.geom as GeoJSON.Polygon | GeoJSON.MultiPolygon,
            properties: {
              region_id: region.id,
              name_so: region.name_so,
              name_en: region.name_en,
              // Not fetched here: this preview is non-interactive and never
              // opens a detail panel, so there's nowhere to show a zone name.
              zone_so: null,
              zone_en: null,
              // level='woreda' here is always ETH's existing 100 -- see the
              // regions_geojson query below, unchanged from before the
              // multi-country demo layer.
              countryIso3: "ETH" as const,
              rulesStatus: "operational" as const,
              cdiCoverage: null,
              level: maxLevel(Object.values(byHazard)),
              droughtLevel: byHazard.drought ?? null,
              floodLevel: byHazard.flood ?? null,
              // This preview always renders the "risk" layer only (fixed,
              // non-interactive, no LayerControl) -- the EO layer fields
              // below are never actually read, so they're filled with
              // neutral placeholders rather than fetched.
              isRiverine: false,
              chirpsAnomalyPct: null,
              chirpsPeriodStart: null,
              chirpsPeriodEnd: null,
              ndviPctOfMean: null,
              ndviPeriodStart: null,
              ndviPeriodEnd: null,
              ndviStatus: null,
              ndviCoverage: null,
              cdiValue: null,
              cdiClass: null,
              cdiDekadStart: null,
              glofasDischargeCms: null,
              glofasLongTermAvgCms: null,
              glofasRatio: null,
              glofasValidDate: null,
            },
          };
        });

      if (features.length > 0) {
        previewMapData = { type: "FeatureCollection", features };
      }
    })(),
  ]);

  return (
    <LandingPage
      user={user}
      previewMapData={previewMapData}
      woredaCount={woredaCount}
      updatedHoursAgo={updatedHoursAgo}
      hasPublishedOutlook={hasPublishedOutlook}
    />
  );
}

import { LandingPage } from "@/components/landing/LandingPage";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { retryOnce } from "@/lib/supabase/retryOnce";
import { getHeldAssessments } from "@/lib/heldAssessments";
import { maxLevel, type HazardLevel, type HazardType } from "@/lib/hazard-levels";
import type { CountryIso3, WoredaProperties } from "@/components/dashboard/HazardMap";
import type { CountryCoverage } from "@/components/landing/LandingPage";

export const metadata = {
  title: "Degdeg — Climate–Health Early Warning for Eastern and Southern Africa",
  description:
    "Degdeg turns satellite Earth observation and climate forecasts into anticipated health impacts and protocol-cited advisories. Operational in Ethiopia's Somali Region, with pilot districts live in Kenya, Uganda and South Africa. Developed by the AHRI AI Innovation Lab.",
};

type RegionGeoJsonRow = {
  id: string;
  name_so: string;
  name_en: string;
  country_iso3: CountryIso3;
  rules_status: "operational" | "pending_codesign";
  geom: GeoJSON.Polygon | GeoJSON.MultiPolygon | null;
};

/** Leaf administrative levels across all four countries -- ETH's admin3 woredas plus the pilot countries' admin1/admin2 units. Same filter the dashboard uses. */
const LEAF_LEVELS = ["woreda", "admin1", "admin2"] as const;

/**
 * Names are listed on the coverage card only when there are few enough to
 * read at a glance; past this, the card shows the count instead. Ethiopia's
 * 100 woredas obviously exceed it; the pilot countries' two districts each
 * do not, which is exactly the distinction a reviewer wants to see.
 */
const MAX_NAMED_DISTRICTS = 4;

type LatestHazardRow = {
  region_id: string;
  hazard: HazardType;
  level: HazardLevel;
  created_at: string;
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
  let previewLoadFailed = false;
  let previewHeldCount = 0;
  let coverage: CountryCoverage[] = [];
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
      // All four countries, not just ETH's woredas -- the hero preview opens
      // on the "All" view, so it has to actually hold the pilot districts,
      // and the coverage cards below are counted from this same read rather
      // than from any hardcoded figure.
      const [{ data: regions, error: regionsError }, { data: hazardStates, error: hazardError }, held] = await Promise.all([
        retryOnce("landing regions", (signal) =>
          supabase
            .from("regions_geojson")
            .select("id, name_so, name_en, country_iso3, rules_status, geom")
            .in("level", LEAF_LEVELS)
            .abortSignal(signal),
        ),
        retryOnce("landing hazard levels", (signal) =>
          supabase
            .from("latest_published_hazard_states")
            .select("region_id, hazard, level, created_at")
            .abortSignal(signal),
        ),
        getHeldAssessments(),
      ]);
      previewLoadFailed = Boolean(regionsError || hazardError || held.failed);
      const hazardRows = (hazardStates ?? []) as LatestHazardRow[];

      const regionRows = (regions ?? []) as RegionGeoJsonRow[];

      // Coverage, grouped from the rows themselves. A country is
      // "operational" only when EVERY one of its regions is -- a single
      // pending region has to pull the whole country back to "rules in
      // co-design", since the page must never over-claim.
      const byCountry = new Map<CountryIso3, RegionGeoJsonRow[]>();
      for (const row of regionRows) {
        const list = byCountry.get(row.country_iso3) ?? [];
        list.push(row);
        byCountry.set(row.country_iso3, list);
      }
      coverage = [...byCountry.entries()]
        .map(([iso3, rows]) => ({
          iso3,
          districtCount: rows.length,
          districtNames:
            rows.length <= MAX_NAMED_DISTRICTS
              ? rows
                  .map((r) => ({ en: r.name_en, so: r.name_so }))
                  .sort((a, b) => a.en.localeCompare(b.en))
              : null,
          rulesStatus: rows.every((r) => r.rules_status === "operational")
            ? ("operational" as const)
            : ("pending_codesign" as const),
        }))
        // Operational countries first, then by size -- Ethiopia leads because
        // it is the live deployment, not because of its ISO code.
        .sort((a, b) => {
          if (a.rulesStatus !== b.rulesStatus) return a.rulesStatus === "operational" ? -1 : 1;
          return b.districtCount - a.districtCount;
        });

      previewHeldCount = regionRows.filter(
        (r) => held.statusOf(r.id, "drought") === "pending" || held.statusOf(r.id, "flood") === "pending",
      ).length;

      const latestCreatedAt = hazardRows.reduce((max, r) => (r.created_at > max ? r.created_at : max), "");
      if (latestCreatedAt) {
        updatedHoursAgo = Math.max(
          0,
          Math.round((Date.now() - new Date(latestCreatedAt).getTime()) / 3_600_000),
        );
      }

      const hazardLevelsByRegion = new Map<string, Partial<Record<HazardType, HazardLevel>>>();
      for (const row of hazardRows) {
        const existing = hazardLevelsByRegion.get(row.region_id) ?? {};
        existing[row.hazard] = row.level;
        hazardLevelsByRegion.set(row.region_id, existing);
      }

      const features = regionRows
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
              // Carried through from the row, not assumed: the preview now
              // covers all four countries, so the pilot districts have to
              // arrive as pending_codesign or HazardMap would paint them as
              // operational regions with no hazard level.
              countryIso3: region.country_iso3,
              rulesStatus: region.rules_status,
              cdiCoverage: null,
              level: maxLevel(Object.values(byHazard)),
              droughtLevel: byHazard.drought ?? null,
              floodLevel: byHazard.flood ?? null,
              // Only the hover and the panel show these, and the preview has
              // neither: it shows previewHeldCount instead.
              droughtPublishedFrom: null,
              floodPublishedFrom: null,
              droughtHeld: null,
              floodHeld: null,
              // This preview always renders the "risk" layer only (fixed,
              // non-interactive, no LayerControl) -- the EO layer fields
              // below are never actually read, so they're filled with
              // neutral placeholders rather than fetched.
              isRiverine: false,
              chirpsRainfallMm: null,
              chirpsPctUse: null,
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

      // A preview with no levels would paint every district as having no hazard.
      if (features.length > 0 && !previewLoadFailed) {
        previewMapData = { type: "FeatureCollection", features };
      }
    })(),
  ]);

  return (
    <LandingPage
      user={user}
      previewMapData={previewMapData}
      previewLoadFailed={previewLoadFailed}
      previewHeldCount={previewHeldCount}
      coverage={coverage}
      updatedHoursAgo={updatedHoursAgo}
      hasPublishedOutlook={hasPublishedOutlook}
    />
  );
}

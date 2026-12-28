import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/auth/session";
import { maxLevel, type HazardLevel, type HazardType } from "@/lib/hazard-levels";
import type { CdiClass } from "@/lib/map-layers";
import { readingAge } from "@/lib/data-sources/freshness";
import { RAINFALL_COLUMNS, rainfallReading, type RainfallRow } from "@/lib/data-sources/rainfallNormal";
import { dailyRun, failedForMost, latestRunDay, mostCommonDay, type RunRow } from "@/lib/dailyRun";
import { retryOnce } from "@/lib/supabase/retryOnce";
import { getHeldAssessments } from "@/lib/heldAssessments";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { NotConfigured } from "@/components/NotConfigured";
import type { WoredaProperties, CountryIso3 } from "@/components/dashboard/HazardMap";
import type { LayerVintages } from "@/components/dashboard/Legend";

type RegionGeoJsonRow = {
  id: string;
  name_so: string;
  name_en: string;
  parent_id: string | null;
  country_iso3: CountryIso3;
  admin_level: string | null;
  rules_status: "operational" | "pending_codesign";
  geom: GeoJSON.Polygon | GeoJSON.MultiPolygon | null;
};

type SourceCoverageRow = {
  region_id: string;
  source_id: string;
  status: "source_not_available";
};

type ZoneRow = {
  id: string;
  name_so: string;
  name_en: string;
};

type RiverineRow = {
  id: string;
  is_riverine: boolean | null;
  river_max_discharge_cms: number | null;
};

type LatestHazardRow = {
  region_id: string;
  hazard: HazardType;
  level: HazardLevel;
  valid_from: string;
  created_at: string;
};

type NdviRow = {
  region_id: string;
  period_start: string;
  period_end: string;
  pct_of_mean: number | null;
  status: "interim" | "revised";
};

type CdiRow = {
  region_id: string;
  dekad_start: string;
  dekad_end: string;
  cdi_value: number;
  cdi_class: CdiClass;
  published_at: string | null;
};

type GlofasRow = {
  region_id: string;
  forecast_issued_at: string;
  valid_date: string;
  discharge_dominant_reach_cms: number | null;
  plausibility_flag: boolean;
};

/** Most recent row per region_id from a list already ordered newest-first. */
function latestByRegion<T extends { region_id: string }>(rows: T[]): Map<string, T> {
  const map = new Map<string, T>();
  for (const row of rows) {
    if (!map.has(row.region_id)) map.set(row.region_id, row);
  }
  return map;
}

export default async function DashboardPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const [supabase, user] = await Promise.all([createClient(), getCurrentUser()]);
  // The four EO reading tables are admin-only under RLS (see their
  // migrations) -- read via the service-role client for this one
  // presentation purpose (showing already-computed, non-sensitive numbers
  // on the public map), same as how lib/data-sources/*.ts already reads
  // them for the AI pipeline. No RLS/schema change involved.
  const admin = createAdminClient();
  const now = new Date();

  const [
    { data: regions, error: regionsError },
    { data: zones },
    { data: riverine },
    { data: hazardStates, error: hazardError },
    { count: reviewQueuePendingCount },
    { data: chirps },
    { data: ndvi },
    { data: cdi },
    { data: glofas },
    { data: sourceCoverage },
    held,
    { data: runs, error: runsError },
  ] = await Promise.all([
    // level is the ETH-only 'woreda' tier plus the multi-country demo
    // layer's generic 'admin1'/'admin2' leaf tiers (Kenya/Uganda/South
    // Africa demo districts) -- see regions.level's check constraint in
    // supabase/migrations/20260922090000_multi_country_regions.sql.
    retryOnce("dashboard regions", (signal) =>
      supabase
        .from("regions_geojson")
        .select("id, name_so, name_en, parent_id, country_iso3, admin_level, rules_status, geom")
        .in("level", ["woreda", "admin1", "admin2"])
        .abortSignal(signal),
    ),
    supabase.from("regions").select("id, name_so, name_en").eq("level", "zone"),
    supabase.from("regions").select("id, is_riverine, river_max_discharge_cms").eq("level", "woreda"),
    // created_at comes with the same rows. Asking for the newest one in a
    // second query doubled the load on the slowest read of the page.
    retryOnce("dashboard hazard levels", (signal) =>
      supabase
        .from("latest_published_hazard_states")
        .select("region_id, hazard, level, valid_from, created_at")
        .abortSignal(signal),
    ),
    // review_queue_admin_only means non-admins (including anonymous) get 0
    // here via RLS, not an error -- the nav badge is admin-only anyway.
    supabase.from("review_queue").select("id", { count: "exact", head: true }).eq("status", "pending"),
    admin
      .from("chirps_rainfall_readings")
      .select(RAINFALL_COLUMNS)
      .order("period_start", { ascending: false })
      .limit(400),
    admin
      .from("ndvi_readings")
      .select("region_id, period_start, period_end, pct_of_mean, status")
      .order("period_start", { ascending: false })
      .limit(400),
    admin
      .from("icpac_cdi_readings")
      .select("region_id, dekad_start, dekad_end, cdi_value, cdi_class, published_at")
      .order("dekad_start", { ascending: false })
      .limit(400),
    admin
      .from("glofas_discharge_readings")
      .select("region_id, forecast_issued_at, valid_date, discharge_dominant_reach_cms, plausibility_flag")
      .order("forecast_issued_at", { ascending: false })
      .limit(200),
    // Explicit "not covered by this source" marker (e.g. ICPAC doesn't
    // cover South Africa) -- distinct from just no icpac_cdi_readings row.
    // See supabase/migrations/20260922090000_multi_country_regions.sql.
    // 'covered' rows exist in the DB too (see supabase/migrations/20260922100000_source_coverage_status_values.sql)
    // but carry no UI-actionable information -- only the 'source_not_available'
    // rows change how a layer renders, so that's all this fetches.
    supabase
      .from("source_coverage")
      .select("region_id, source_id, status")
      .eq("status", "source_not_available")
      .in("source_id", ["icpac-cdi", "ndvi-eviirs"]),
    getHeldAssessments(),
    admin.from("ingestion_runs").select("zone, started_at, succeeded_count").gte("started_at", latestRunDay(now)),
  ]);
  if (runsError) console.error("dashboard daily run: query failed", runsError.code, runsError.message);

  const zoneById = new Map(((zones ?? []) as ZoneRow[]).map((z) => [z.id, z]));
  const riverineById = new Map(((riverine ?? []) as RiverineRow[]).map((r) => [r.id, r]));
  const coverageRows = (sourceCoverage ?? []) as SourceCoverageRow[];
  const cdiCoverageByRegion = new Map(
    coverageRows.filter((r) => r.source_id === "icpac-cdi").map((r) => [r.region_id, r.status]),
  );
  const ndviCoverageByRegion = new Map(
    coverageRows.filter((r) => r.source_id === "ndvi-eviirs").map((r) => [r.region_id, r.status]),
  );
  const hazardRows = (hazardStates ?? []) as LatestHazardRow[];
  const latestCreatedAt = maxBy(hazardRows, (r) => r.created_at, (r) => r.created_at);

  const districts = ((regions ?? []) as RegionGeoJsonRow[]).filter((r) => r.rules_status === "operational").length;
  const run = dailyRun((runs ?? []) as RunRow[], now);
  const levelsFrom = mostCommonDay(hazardRows.map((r) => r.created_at));
  const runFailure = !runsError && levelsFrom && failedForMost(run, districts) ? { isToday: run.isToday, levelsFrom } : null;

  const hazardsByRegion = new Map<string, Partial<Record<HazardType, LatestHazardRow>>>();
  for (const row of hazardRows) {
    const existing = hazardsByRegion.get(row.region_id) ?? {};
    existing[row.hazard] = row;
    hazardsByRegion.set(row.region_id, existing);
  }

  const chirpsByRegion = latestByRegion((chirps ?? []) as unknown as RainfallRow[]);
  const ndviByRegion = latestByRegion((ndvi ?? []) as NdviRow[]);
  const cdiByRegion = latestByRegion((cdi ?? []) as CdiRow[]);
  const glofasByRegion = latestByRegion((glofas ?? []) as GlofasRow[]);

  // Per-layer vintage shown in the legend when that layer is active -- the
  // most recent period any woreda actually has, computed from the same rows
  // rather than trusted to be the first row of each already-sorted query
  // (a region-by-region gap could otherwise make the "most recent" claim
  // wrong by a period).
  const vintages: LayerVintages = {
    chirps: maxBy(chirpsByRegion.values(), (r) => r.period_end, (r) => ({
      periodStart: r.period_start,
      periodEnd: r.period_end,
      age: readingAge("chirps-rainfall", { periodStart: r.period_start, periodEnd: r.period_end }),
    })),
    ndvi: maxBy(ndviByRegion.values(), (r) => r.period_end, (r) => ({
      periodStart: r.period_start,
      periodEnd: r.period_end,
      status: r.status,
      age: readingAge("ndvi-eviirs", { periodStart: r.period_start, periodEnd: r.period_end }),
    })),
    cdi: maxBy(cdiByRegion.values(), (r) => r.dekad_end, (r) => ({
      dekadStart: r.dekad_start,
      publishedAt: r.published_at,
      age: readingAge("icpac-cdi", { periodStart: r.dekad_start, periodEnd: r.dekad_end }),
    })),
    glofas: maxBy(glofasByRegion.values(), (r) => r.valid_date, (r) => ({
      validDate: r.valid_date,
      forecastIssuedAt: r.forecast_issued_at,
      age: readingAge("glofas-discharge", { periodStart: r.valid_date, periodEnd: r.valid_date }),
    })),
  };

  const features: GeoJSON.Feature<
    GeoJSON.Polygon | GeoJSON.MultiPolygon,
    WoredaProperties
  >[] = ((regions ?? []) as RegionGeoJsonRow[])
    .filter((region) => region.geom !== null)
    .map((region, index) => {
      const byHazard = hazardsByRegion.get(region.id) ?? {};
      const zone = region.parent_id ? zoneById.get(region.parent_id) : undefined;
      const riverInfo = riverineById.get(region.id);
      const isRiverine = riverInfo?.is_riverine ?? false;

      const chirpsRow = chirpsByRegion.get(region.id);
      const rainfall = chirpsRow ? rainfallReading(chirpsRow) : null;
      const ndviRow = ndviByRegion.get(region.id);
      const cdiRow = cdiByRegion.get(region.id);
      const glofasRow = glofasByRegion.get(region.id);

      // A plausibility-flagged or missing GloFAS reading is NOT a value --
      // excluded from the choropleth exactly like it's excluded from
      // interpret.ts, never silently rendered as zero/low.
      const glofasUsable = glofasRow && !glofasRow.plausibility_flag && glofasRow.discharge_dominant_reach_cms !== null;
      const glofasDischargeCms = glofasUsable ? glofasRow!.discharge_dominant_reach_cms : null;
      const glofasRatio =
        glofasDischargeCms !== null && riverInfo?.river_max_discharge_cms
          ? glofasDischargeCms / riverInfo.river_max_discharge_cms
          : null;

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
          countryIso3: region.country_iso3,
          rulesStatus: region.rules_status,
          cdiCoverage: cdiCoverageByRegion.get(region.id) ?? null,
          level: maxLevel(Object.values(byHazard).map((row) => row.level)),
          droughtLevel: byHazard.drought?.level ?? null,
          floodLevel: byHazard.flood?.level ?? null,
          droughtPublishedFrom: byHazard.drought?.valid_from ?? null,
          floodPublishedFrom: byHazard.flood?.valid_from ?? null,
          droughtHeld: held.statusOf(region.id, "drought"),
          floodHeld: held.statusOf(region.id, "flood"),
          isRiverine,
          chirpsRainfallMm: rainfall?.rainfallMm ?? null,
          chirpsPctUse: rainfall?.pctUse ?? null,
          chirpsAnomalyPct: rainfall?.pctUse === "ignored" ? null : (rainfall?.anomalyPct ?? null),
          chirpsPeriodStart: chirpsRow?.period_start ?? null,
          chirpsPeriodEnd: chirpsRow?.period_end ?? null,
          ndviPctOfMean: ndviRow?.pct_of_mean ?? null,
          ndviPeriodStart: ndviRow?.period_start ?? null,
          ndviPeriodEnd: ndviRow?.period_end ?? null,
          ndviStatus: ndviRow?.status ?? null,
          ndviCoverage: ndviCoverageByRegion.get(region.id) ?? null,
          cdiValue: cdiRow?.cdi_value ?? null,
          cdiClass: cdiRow?.cdi_class ?? null,
          cdiDekadStart: cdiRow?.dekad_start ?? null,
          glofasDischargeCms,
          glofasLongTermAvgCms: riverInfo?.river_max_discharge_cms ?? null,
          glofasRatio,
          glofasValidDate: glofasUsable ? glofasRow!.valid_date : null,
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
      vintages={vintages}
      hazardLoadFailed={Boolean(regionsError || hazardError || held.failed)}
      runFailure={runFailure}
    />
  );
}

/** Picks the row with the largest date-string key (ISO dates sort lexically) and maps it to the caller's shape; undefined when the iterable is empty. */
function maxBy<T, R>(items: Iterable<T>, keyOf: (item: T) => string, mapTo: (item: T) => R): R | null {
  let best: T | null = null;
  for (const item of items) {
    if (!best || keyOf(item) > keyOf(best)) best = item;
  }
  return best ? mapTo(best) : null;
}

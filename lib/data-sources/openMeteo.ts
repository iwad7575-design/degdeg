import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DataSource, DataSourceFetchResult, NormalizedSignal, RegionInput } from "./types";

export type RiverBasin = "shabelle" | "fafan" | "genale" | "other";

export type WoredaCentroid = {
  region_id: string;
  name_en: string;
  name_so: string;
  lon: number;
  lat: number;
  /** Static, one-time HydroRIVERS spatial join (scripts/gis/tag_riverine_woredas.py) -- see supabase/migrations/20260818090000_riverine_woredas.sql. Not a per-run signal. */
  is_riverine: boolean | null;
  river_basin: RiverBasin | null;
  river_max_stream_order: number | null;
  river_max_discharge_cms: number | null;
  /** 'pending_codesign' regions must never reach interpretHazard/anticipateHealthRisks -- gated in app/api/ingest/forecast/route.ts's processWoreda. See supabase/migrations/20260922090000_multi_country_regions.sql. */
  rules_status: "operational" | "pending_codesign";
};

/**
 * Fetches woreda centroids via the woreda_centroids() RPC (service-role only
 * — see supabase/migrations/20260724090000_ai_pipeline.sql and the zone-
 * filter follow-up in 20260727140000_woreda_centroids_by_zone.sql). Pass
 * zoneName to scope to one zone's woredas (case-insensitive match against
 * the parent zone's name_en); omit it to get every woreda. Gained the
 * riverine columns 2026-08-18 -- see WoredaCentroid.
 */
export async function getWoredaCentroids(
  supabase: SupabaseClient,
  zoneName?: string,
): Promise<WoredaCentroid[]> {
  const { data, error } = await supabase.rpc("woreda_centroids", {
    p_zone_name: zoneName ?? null,
  });
  if (error) {
    throw new Error(`Failed to load woreda centroids: ${error.message}`);
  }
  return (data ?? []) as WoredaCentroid[];
}

export type RegionCentroid = WoredaCentroid & {
  country_iso3: string;
};

type RegionCentroidRow = {
  id: string;
  name: string;
  country_iso3: string;
  lat: number;
  lon: number;
  name_so: string;
  is_riverine: boolean | null;
  river_max_stream_order: number | null;
  river_max_discharge_cms: number | null;
  rules_status: "operational" | "pending_codesign";
};

/**
 * Fetches every leaf-reporting-tier region's centroid across all enabled
 * countries via the region_centroids() RPC (service-role only -- see
 * supabase/migrations/20260922110000_open_meteo_decouple.sql), optionally
 * scoped to one countryIso3. Unlike getWoredaCentroids/woreda_centroids
 * (left in place, unused by this call site as of this function's
 * introduction), this has no zone filter and no ETH-only level/parent-join
 * restriction -- app/api/ingest/forecast/route.ts's per-zone Vercel crons
 * still each call this once per invocation and get every leaf region back
 * regardless of zone (the "do not widen the zone-split crons" instruction
 * this was written against -- six extra regions is negligible).
 *
 * Returned shape matches WoredaCentroid (region_id/name_en, not the RPC's
 * raw id/name) so app/api/ingest/forecast/route.ts's processWoreda needed
 * no changes to its field accesses, only to its region-source call site.
 * river_basin is always null here -- region_centroids doesn't return it,
 * same pre-existing gap woreda_centroids already has (that RPC has no
 * river_basin column either; RiverBasin classification is ETH-only and not
 * wired into either RPC yet).
 */
export async function getRegionCentroids(
  supabase: SupabaseClient,
  countryIso3?: string,
): Promise<RegionCentroid[]> {
  const { data, error } = await supabase.rpc("region_centroids", {
    p_country_iso3: countryIso3 ?? null,
  });
  if (error) {
    throw new Error(`Failed to load region centroids: ${error.message}`);
  }
  return ((data ?? []) as RegionCentroidRow[]).map((row) => ({
    region_id: row.id,
    name_en: row.name,
    name_so: row.name_so,
    lon: row.lon,
    lat: row.lat,
    country_iso3: row.country_iso3,
    is_riverine: row.is_riverine,
    river_basin: null,
    river_max_stream_order: row.river_max_stream_order,
    river_max_discharge_cms: row.river_max_discharge_cms,
    rules_status: row.rules_status,
  }));
}

export type OpenMeteoDaily = {
  time: string[];
  precipitation_sum: number[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
};

export type OpenMeteoForecast = {
  latitude: number;
  longitude: number;
  daily: OpenMeteoDaily;
  [key: string]: unknown;
};

// Open-Meteo's free tier throttles concurrent requests (429) once the
// forecast-ingestion route started batching 10 woredas at a time -- this
// backoff is specific to that one call; the OpenAI calls elsewhere in the
// pipeline aren't rate-limited the same way and don't need it. A 2-step
// (500/1500ms) version was tried to protect the route's 300s budget, but a
// live run timed out anyway (70/100 done) -- Open-Meteo's throttling seems
// to vary enough run to run that the shorter cap didn't reliably help, so
// this is back to 3 steps pending a structural fix (see ingestion_runs).
const RATE_LIMIT_RETRY_DELAYS_MS = [500, 1500, 4000];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Free, no-key 14-day precipitation + temperature forecast for one point.
 * https://open-meteo.com/en/docs
 */
export async function fetchForecast(
  lat: number,
  lon: number,
): Promise<OpenMeteoForecast> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", lat.toString());
  url.searchParams.set("longitude", lon.toString());
  url.searchParams.set(
    "daily",
    "precipitation_sum,temperature_2m_max,temperature_2m_min",
  );
  url.searchParams.set("forecast_days", "14");
  url.searchParams.set("timezone", "auto");

  for (let attempt = 0; ; attempt++) {
    const hasRetriesLeft = attempt < RATE_LIMIT_RETRY_DELAYS_MS.length;

    // fetch() itself can throw (network reset, DNS failure, etc.) before any
    // response with a status code exists -- that needs the same retry path
    // as a 429, not an immediate failure.
    let response: Response;
    try {
      response = await fetch(url);
    } catch (err) {
      if (!hasRetriesLeft) {
        throw new Error(
          `Open-Meteo request failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      await sleep(RATE_LIMIT_RETRY_DELAYS_MS[attempt]);
      continue;
    }

    if (response.ok) {
      return (await response.json()) as OpenMeteoForecast;
    }

    const body = await response.text();
    if (response.status !== 429 || !hasRetriesLeft) {
      throw new Error(`Open-Meteo request failed (${response.status}): ${body}`);
    }

    await sleep(RATE_LIMIT_RETRY_DELAYS_MS[attempt]);
  }
}

export type ForecastSummary = {
  totalPrecipitationMm: number;
  maxDailyPrecipitationMm: number;
  daysWithHeavyRain: number;
  /** Longest run of consecutive days with measurable rain (>= WET_DAY_THRESHOLD_MM) — a saturated-ground/runoff signal distinct from a single heavy-rain day. */
  maxConsecutiveWetDays: number;
  maxTempC: number;
  avgMaxTempC: number;
};

const HEAVY_RAIN_THRESHOLD_MM = 30;
const WET_DAY_THRESHOLD_MM = 1;

/**
 * Reduces the raw Open-Meteo payload to the handful of numbers the AI
 * Stage 1 prompt needs — keeps the prompt small and the figures auditable
 * against the raw_data stored alongside them.
 */
export function summarizeForecast(forecast: OpenMeteoForecast): ForecastSummary {
  const precip = forecast.daily.precipitation_sum ?? [];
  const maxTemps = forecast.daily.temperature_2m_max ?? [];

  const totalPrecipitationMm = precip.reduce((sum, v) => sum + v, 0);
  const maxDailyPrecipitationMm = precip.length > 0 ? Math.max(...precip) : 0;
  const daysWithHeavyRain = precip.filter((v) => v >= HEAVY_RAIN_THRESHOLD_MM).length;

  let maxConsecutiveWetDays = 0;
  let currentWetStreak = 0;
  for (const v of precip) {
    if (v >= WET_DAY_THRESHOLD_MM) {
      currentWetStreak += 1;
      maxConsecutiveWetDays = Math.max(maxConsecutiveWetDays, currentWetStreak);
    } else {
      currentWetStreak = 0;
    }
  }

  const maxTempC = maxTemps.length > 0 ? Math.max(...maxTemps) : 0;
  const avgMaxTempC =
    maxTemps.length > 0 ? maxTemps.reduce((sum, v) => sum + v, 0) / maxTemps.length : 0;

  return {
    totalPrecipitationMm,
    maxDailyPrecipitationMm,
    daysWithHeavyRain,
    maxConsecutiveWetDays,
    maxTempC,
    avgMaxTempC,
  };
}

const OPEN_METEO_ATTRIBUTION = "Open-Meteo (open-access weather forecast API)";

/**
 * DataSource adapter over fetchForecast/summarizeForecast above -- purely
 * additive, calls the exact same functions with the exact same arguments,
 * so routing through this changes nothing about what gets fetched or how.
 * Loops sequentially over `regions`; every current call site passes a
 * single-element array (one woreda at a time, inside the existing
 * per-woreda batch loop in app/api/ingest/forecast/route.ts), so this never
 * changes Open-Meteo's request concurrency/timing either.
 */
export const openMeteoSource: DataSource = {
  id: "open-meteo",
  displayName: OPEN_METEO_ATTRIBUTION,
  async fetchSignals(regions: RegionInput[]): Promise<DataSourceFetchResult> {
    const fetchedAt = new Date();
    const periodEnd = new Date(fetchedAt.getTime() + 14 * 24 * 60 * 60 * 1000);
    const signals: NormalizedSignal[] = [];

    for (const region of regions) {
      const raw = await fetchForecast(region.lat, region.lon);
      const summary = summarizeForecast(raw);
      signals.push({
        sourceId: "open-meteo",
        variable: "precipitation_forecast",
        value: summary,
        periodStart: fetchedAt.toISOString(),
        periodEnd: periodEnd.toISOString(),
        spatialRef: { regionId: region.region_id, lat: region.lat, lon: region.lon },
        attribution: OPEN_METEO_ATTRIBUTION,
        fetchedAt: fetchedAt.toISOString(),
        raw,
      });
    }

    return { signals };
  },
};

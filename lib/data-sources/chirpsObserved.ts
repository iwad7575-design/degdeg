import "server-only";
import { createAdminClient } from "../supabase/admin";
import { RAINFALL_COLUMNS, rainfallReading, type RainfallRow } from "./rainfallNormal";
import { lastRainySeason, type SeasonRainfall } from "./seasonRainfall";
import type { DataSource, DataSourceFetchResult, NormalizedSignal, RegionInput } from "./types";

const CHIRPS_ATTRIBUTION =
  "CHIRPS v3 (Climate Hazards Center, UCSB/USGS) — observed pentadal rainfall, zonal mean over woreda polygon";

type ChirpsReadingRow = RainfallRow & {
  published_at: string | null;
  fetched_at: string;
  source_file: string;
};

/**
 * The DataSource used by the main per-woreda ingest flow -- a fast cache
 * read only, mirroring icpacSource in icpac.ts exactly. Never fetches or
 * processes a raster itself; that all happens in scripts/gis/ingest_chirps.py
 * (run by .github/workflows/ingest-chirps.yml, off Vercel entirely -- see
 * docs/gis-architecture.md). Calling this once per woreda, 11x/day across
 * zone runs, stays cheap because it's just a Supabase select.
 */
export const chirpsObservedSource: DataSource = {
  id: "chirps-rainfall",
  displayName: CHIRPS_ATTRIBUTION,
  async fetchSignals(regions: RegionInput[]): Promise<DataSourceFetchResult> {
    const supabase = createAdminClient();
    const regionIds = regions.map((r) => r.region_id);

    const [{ data, error }, { data: normals, error: normalsError }] = await Promise.all([
      supabase
        .from("chirps_rainfall_readings")
        .select(`${RAINFALL_COLUMNS}, published_at, fetched_at, source_file`)
        .in("region_id", regionIds)
        .order("period_start", { ascending: false }),
      supabase
        .from("climatology_baselines")
        .select("region_id, month, mean_value")
        .eq("variable", "chirps_rainfall_monthly")
        .in("region_id", regionIds),
    ]);

    if (error) {
      throw new Error(`Failed to read chirps_rainfall_readings: ${error.message}`);
    }

    if (normalsError) {
      throw new Error(`Failed to read climatology_baselines: ${normalsError.message}`);
    }

    const latestByRegion = new Map<string, ChirpsReadingRow>();
    for (const row of (data ?? []) as unknown as ChirpsReadingRow[]) {
      if (!latestByRegion.has(row.region_id)) {
        latestByRegion.set(row.region_id, row);
      }
    }

    const signals: NormalizedSignal[] = [];
    const warnings: string[] = [];
    for (const region of regions) {
      const row = latestByRegion.get(region.region_id);
      if (!row) {
        warnings.push(`No cached CHIRPS reading for region ${region.region_id} yet`);
        continue;
      }
      // NormalizedSignal.value is Record<string, number> -- rainfallAnomalyPct
      // is omitted (not set to a sentinel like 0) when no climatology exists
      // yet for this woreda/month, so "no anomaly available" is never
      // confused with "zero anomaly."
      // The normal goes along with the percentage, which can't be judged without it.
      const reading = rainfallReading(row);
      const value: Record<string, number | SeasonRainfall> = { rainfallMm: reading.rainfallMm };
      if (reading.anomalyPct !== null && reading.normalPer5DaysMm !== null) {
        value.rainfallAnomalyPct = reading.anomalyPct;
        value.normalPer5DaysMm = reading.normalPer5DaysMm;
      }

      // Only while the 5-day percentage can't be trusted, i.e. in a dry season.
      const lastSeason =
        reading.pctUse === "ignored" || reading.pctUse === "unreliable"
          ? lastRainySeason(
              ((data ?? []) as unknown as ChirpsReadingRow[]).filter((r) => r.region_id === region.region_id),
              new Map((normals ?? []).filter((n) => n.region_id === region.region_id).map((n) => [n.month as number, n.mean_value as number])),
            )
          : null;
      if (lastSeason) value.lastSeason = lastSeason;
      signals.push({
        sourceId: "chirps-rainfall",
        variable: "observed_rainfall",
        value,
        unit: "mm",
        periodStart: row.period_start,
        periodEnd: row.period_end,
        spatialRef: { regionId: region.region_id, lat: region.lat, lon: region.lon },
        attribution: CHIRPS_ATTRIBUTION,
        publishedAt: row.published_at ?? undefined,
        fetchedAt: row.fetched_at,
        raw: { source_file: row.source_file },
      });
    }

    return { signals, warnings: warnings.length > 0 ? warnings : undefined };
  },
};

import "server-only";
import { createAdminClient } from "../supabase/admin";
import type { DataSource, DataSourceFetchResult, NormalizedSignal, RegionInput } from "./types";

const NDVI_ATTRIBUTION =
  "FEWS NET eVIIRS NDVI (USGS EROS) — observed vegetation condition, zonal mean over woreda polygon, % of 2012-2021 mean";

type NdviReadingRow = {
  region_id: string;
  period_start: string;
  period_end: string;
  ndvi_value: number | null;
  pct_of_mean: number | null;
  status: "interim" | "revised";
  source_last_modified: string;
  fetched_at: string;
};

/**
 * The DataSource used by the main per-woreda ingest flow -- a fast cache
 * read only, same shape as icpacSource/chirpsObservedSource. Never fetches
 * or processes a raster itself; that all happens in
 * scripts/gis/ingest_ndvi.py (run by .github/workflows/ingest-ndvi.yml).
 *
 * One departure from those two: ndvi_readings is append-only (see its
 * migration), so "the current reading" means the latest fetched_at among
 * rows for the latest period_start -- not a single upserted row. Ordering
 * by period_start desc, then taking the first row seen per region
 * (already itself the most-recently-fetched thanks to the second sort
 * key) gives exactly that.
 */
export const ndviObservedSource: DataSource = {
  id: "ndvi-eviirs",
  displayName: NDVI_ATTRIBUTION,
  async fetchSignals(regions: RegionInput[]): Promise<DataSourceFetchResult> {
    const supabase = createAdminClient();
    const regionIds = regions.map((r) => r.region_id);

    const { data, error } = await supabase
      .from("ndvi_readings")
      .select("region_id, period_start, period_end, ndvi_value, pct_of_mean, status, source_last_modified, fetched_at")
      .in("region_id", regionIds)
      .order("period_start", { ascending: false })
      .order("fetched_at", { ascending: false });

    if (error) {
      throw new Error(`Failed to read ndvi_readings: ${error.message}`);
    }

    const latestByRegion = new Map<string, NdviReadingRow>();
    for (const row of (data ?? []) as NdviReadingRow[]) {
      if (!latestByRegion.has(row.region_id)) {
        latestByRegion.set(row.region_id, row);
      }
    }

    const signals: NormalizedSignal[] = [];
    const warnings: string[] = [];
    for (const region of regions) {
      const row = latestByRegion.get(region.region_id);
      if (!row) {
        warnings.push(`No cached NDVI reading for region ${region.region_id} yet`);
        continue;
      }
      // pctOfMean is the primary drought-evidence signal (Degdeg doesn't
      // derive it -- it's FEWS NET's own precomputed product); ndviValue is
      // carried for display/audit. Both omitted (not zeroed) when null, so
      // "no valid pixel for this woreda/period" is never confused with a
      // real 0.
      const value: Record<string, number | string> = { status: row.status };
      if (row.pct_of_mean !== null) value.pctOfMean = row.pct_of_mean;
      if (row.ndvi_value !== null) value.ndviValue = row.ndvi_value;

      signals.push({
        sourceId: "ndvi-eviirs",
        variable: "vegetation_condition",
        value,
        unit: "pct-of-mean",
        periodStart: row.period_start,
        periodEnd: row.period_end,
        spatialRef: { regionId: region.region_id, lat: region.lat, lon: region.lon },
        attribution: NDVI_ATTRIBUTION,
        publishedAt: row.source_last_modified,
        fetchedAt: row.fetched_at,
      });
    }

    return { signals, warnings: warnings.length > 0 ? warnings : undefined };
  },
};

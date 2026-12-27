import "server-only";
import { createAdminClient } from "../supabase/admin";
import type { DataSource, DataSourceFetchResult, NormalizedSignal, RegionInput } from "./types";

/**
 * Raster download + true polygon zonal statistics now live entirely in
 * scripts/gis/ingest_icpac.py (run by .github/workflows/ingest-icpac.yml,
 * off Vercel -- same pattern as CHIRPS, see docs/gis-architecture.md).
 * Migrated 2026-08-16 from this file's original centroid-pixel-sampling
 * TypeScript implementation; see docs/data-sources.md for the measured
 * effect that migration had on cached values. This file now only reads the
 * cache the Python job writes -- it never downloads or parses a raster.
 */

const ICPAC_ATTRIBUTION =
  "ICPAC (IGAD Climate Prediction and Applications Centre) — Combined Drought Indicator, CC BY 4.0";

type CdiReadingRow = {
  region_id: string;
  dekad_start: string;
  dekad_end: string;
  cdi_value: number;
  cdi_class: string;
  published_at: string | null;
  fetched_at: string;
  source_file: string;
};

/**
 * The DataSource used by the main per-woreda ingest flow -- a fast cache
 * read only. Never downloads or parses the raster itself -- calling this
 * once per woreda, 11x/day across zone runs, must stay cheap.
 */
export const icpacSource: DataSource = {
  id: "icpac-cdi",
  displayName: ICPAC_ATTRIBUTION,
  async fetchSignals(regions: RegionInput[]): Promise<DataSourceFetchResult> {
    const supabase = createAdminClient();
    const regionIds = regions.map((r) => r.region_id);

    const { data, error } = await supabase
      .from("icpac_cdi_readings")
      .select("region_id, dekad_start, dekad_end, cdi_value, cdi_class, published_at, fetched_at, source_file")
      .in("region_id", regionIds)
      .order("dekad_start", { ascending: false });

    if (error) {
      throw new Error(`Failed to read icpac_cdi_readings: ${error.message}`);
    }

    const rowsByRegion = new Map<string, CdiReadingRow[]>();
    for (const row of (data ?? []) as CdiReadingRow[]) {
      rowsByRegion.set(row.region_id, [...(rowsByRegion.get(row.region_id) ?? []), row]);
    }

    const signals: NormalizedSignal[] = [];
    const warnings: string[] = [];
    for (const region of regions) {
      const rows = rowsByRegion.get(region.region_id) ?? [];
      const row = rows[0];
      if (!row) {
        warnings.push(`No cached CDI reading for region ${region.region_id} yet`);
        continue;
      }
      signals.push({
        sourceId: "icpac-cdi",
        variable: "combined_drought_indicator",
        value: row.cdi_class,
        unit: "cdi-class",
        periodStart: row.dekad_start,
        periodEnd: row.dekad_end,
        spatialRef: { regionId: region.region_id, lat: region.lat, lon: region.lon },
        attribution: ICPAC_ATTRIBUTION,
        publishedAt: row.published_at ?? undefined,
        fetchedAt: row.fetched_at,
        raw: {
          cdi_value: row.cdi_value,
          source_file: row.source_file,
          /** Newest first, for rules that need a sustained drought (lib/ai/sustainedDrought.ts). */
          recentDekads: rows
            .slice(0, 12)
            .map((r) => ({ dekadStart: r.dekad_start, dekadEnd: r.dekad_end, cdiClass: r.cdi_class })),
        },
      });
    }

    return { signals, warnings: warnings.length > 0 ? warnings : undefined };
  },
};

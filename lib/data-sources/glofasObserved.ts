import "server-only";
import { createAdminClient } from "../supabase/admin";
import type { DataSource, DataSourceFetchResult, NormalizedSignal, RegionInput } from "./types";

const GLOFAS_ATTRIBUTION =
  "GloFAS (Copernicus/ECMWF Global Flood Awareness System) — river discharge forecast, dominant-reach value";

type GlofasReadingRow = {
  region_id: string;
  forecast_issued_at: string;
  leadtime_hours: number;
  valid_date: string;
  discharge_dominant_reach_cms: number | null;
  return_period_class: "below_2yr" | "2yr_5yr" | "5yr_20yr" | "above_20yr" | null;
  threshold_2yr_cms: number | null;
  threshold_5yr_cms: number | null;
  threshold_20yr_cms: number | null;
  plausibility_flag: boolean;
  plausibility_note: string | null;
  published_at: string | null;
  fetched_at: string;
};

/**
 * The DataSource used by the main per-woreda ingest flow -- a fast cache
 * read only, same shape as icpacSource/chirpsObservedSource/ndviObservedSource.
 * Never fetches or computes anything itself; that all happens in
 * scripts/gis/ingest_glofas.py.
 *
 * Two things this source deliberately does that the others don't:
 *   - A row with plausibility_flag = true is NEVER surfaced as a signal --
 *     it's returned as a warning instead, the same code path as "no
 *     reading yet." A flagged reading (e.g. a repeat of the grid-snap bug
 *     that silently returned 0 for two real woredas during research) must
 *     never quietly read as "no flood risk" -- excluding it entirely is
 *     safer than passing a value interpret.ts can't tell is suspect.
 *   - A non-riverine woreda never has a cached row at all (the ingestion
 *     script only ever writes rows for regions.is_riverine = true -- there
 *     is no discharge signal to compute for a woreda with no major river).
 *
 * INTERIM STATE (until Gumbel/L-moments thresholds are computed from the
 * GloFAS-ERA5 historical archive, see scripts/gis/compute_glofas_thresholds.py
 * -- not yet built, blocked on a multi-decade CDS/EWDS historical download):
 * return_period_class is null on every stored reading right now. Unlike the
 * original design (which excluded a reading with no return-period class),
 * this source now surfaces it anyway -- with the woreda's HydroRIVERS
 * long-term average discharge (regions.river_max_discharge_cms) attached, so
 * interpret.ts can give the model raw-discharge-vs-average context instead
 * of silently having no flood signal at all for riverine woredas while the
 * threshold computation is still in progress. Once return_period_class
 * starts getting populated, that reading naturally switches back to the
 * return-period framing -- no code change needed here for the transition.
 */
export const glofasObservedSource: DataSource = {
  id: "glofas-discharge",
  displayName: GLOFAS_ATTRIBUTION,
  async fetchSignals(regions: RegionInput[]): Promise<DataSourceFetchResult> {
    const supabase = createAdminClient();
    const regionIds = regions.map((r) => r.region_id);

    const [readingsResult, regionsResult] = await Promise.all([
      supabase
        .from("glofas_discharge_readings")
        .select(
          "region_id, forecast_issued_at, leadtime_hours, valid_date, discharge_dominant_reach_cms, return_period_class, threshold_2yr_cms, threshold_5yr_cms, threshold_20yr_cms, plausibility_flag, plausibility_note, published_at, fetched_at",
        )
        .in("region_id", regionIds)
        .order("forecast_issued_at", { ascending: false }),
      supabase.from("regions").select("id, river_max_discharge_cms").in("id", regionIds),
    ]);

    if (readingsResult.error) {
      throw new Error(`Failed to read glofas_discharge_readings: ${readingsResult.error.message}`);
    }
    if (regionsResult.error) {
      throw new Error(`Failed to read regions.river_max_discharge_cms: ${regionsResult.error.message}`);
    }

    const longTermAverageByRegion = new Map<string, number | null>(
      (regionsResult.data ?? []).map((r) => [r.id as string, r.river_max_discharge_cms as number | null]),
    );

    const latestByRegion = new Map<string, GlofasReadingRow>();
    for (const row of (readingsResult.data ?? []) as GlofasReadingRow[]) {
      if (!latestByRegion.has(row.region_id)) {
        latestByRegion.set(row.region_id, row);
      }
    }

    const signals: NormalizedSignal[] = [];
    const warnings: string[] = [];
    for (const region of regions) {
      const row = latestByRegion.get(region.region_id);
      if (!row) {
        warnings.push(`No cached GloFAS reading for region ${region.region_id} yet (not riverine, or not yet ingested)`);
        continue;
      }
      if (row.plausibility_flag || row.discharge_dominant_reach_cms === null) {
        warnings.push(
          `GloFAS reading for region ${region.region_id} excluded: ${row.plausibility_note ?? "flagged as implausible or incomplete"}`,
        );
        continue;
      }

      const value: Record<string, number | string> = {
        dischargeCms: row.discharge_dominant_reach_cms,
        forecastIssuedAt: row.forecast_issued_at,
        leadtimeHours: row.leadtime_hours,
      };
      const longTermAverageCms = longTermAverageByRegion.get(region.region_id);
      if (longTermAverageCms !== undefined && longTermAverageCms !== null) {
        value.longTermAverageCms = longTermAverageCms;
      }
      if (row.return_period_class !== null) {
        value.returnPeriodClass = row.return_period_class;
        value.threshold2yrCms = row.threshold_2yr_cms ?? 0;
        value.threshold5yrCms = row.threshold_5yr_cms ?? 0;
        value.threshold20yrCms = row.threshold_20yr_cms ?? 0;
      }

      signals.push({
        sourceId: "glofas-discharge",
        variable: "river_discharge_forecast",
        value,
        unit: "m3/s",
        periodStart: row.valid_date,
        periodEnd: row.valid_date,
        spatialRef: { regionId: region.region_id, lat: region.lat, lon: region.lon },
        attribution: GLOFAS_ATTRIBUTION,
        publishedAt: row.published_at ?? row.forecast_issued_at,
        fetchedAt: row.fetched_at,
      });
    }

    return { signals, warnings: warnings.length > 0 ? warnings : undefined };
  },
};

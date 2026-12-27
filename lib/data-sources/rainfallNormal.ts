/**
 * When a CHIRPS percent-of-normal can be trusted. In the dry season the normal
 * is so small that a fraction of a millimetre reads as "-90%".
 *
 * Both cut-offs are Degdeg's own, set from its December 2026 readings: no
 * published standard was found. They are stated on the methodology page, so
 * change them together.
 */
export const RAIN_PCT_IGNORED_BELOW_MM = 3;
export const RAIN_PCT_UNRELIABLE_BELOW_MM = 5;

/**
 * - ignored: never shown or given to the AI, only the millimetres are
 * - unreliable: shown with that label, and never the only reason for a level
 */
export type RainfallPctUse = "reliable" | "unreliable" | "ignored";

/** A chirps_rainfall_readings row selected with RAINFALL_COLUMNS. */
export type RainfallRow = {
  region_id: string;
  period_start: string;
  period_end: string;
  rainfall_mm: number;
  rainfall_anomaly_pct: number | null;
  climatology_baselines: { mean_value: number } | null;
};

export const RAINFALL_COLUMNS =
  "region_id, period_start, period_end, rainfall_mm, rainfall_anomaly_pct, climatology_baselines(mean_value)";

/** The monthly normal scaled to 5 days, as ingest_chirps.py does for a 5-day period. */
export function normalPer5Days(monthlyNormalMm: number, periodStart: string): number {
  const [year, month] = periodStart.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return (monthlyNormalMm * 5) / daysInMonth;
}

export function rainfallPctUse(normalPer5DaysMm: number): RainfallPctUse {
  if (normalPer5DaysMm < RAIN_PCT_IGNORED_BELOW_MM) return "ignored";
  return normalPer5DaysMm < RAIN_PCT_UNRELIABLE_BELOW_MM ? "unreliable" : "reliable";
}

export type RainfallReading = {
  rainfallMm: number;
  /** Null when there is no normal to compare with. Check `pctUse` before using it. */
  anomalyPct: number | null;
  normalPer5DaysMm: number | null;
  pctUse: RainfallPctUse | null;
};

export function rainfallReading(row: RainfallRow): RainfallReading {
  const monthly = row.climatology_baselines?.mean_value;
  if (typeof monthly !== "number" || row.rainfall_anomaly_pct === null) {
    return { rainfallMm: row.rainfall_mm, anomalyPct: null, normalPer5DaysMm: null, pctUse: null };
  }
  const normal = normalPer5Days(monthly, row.period_start);
  return {
    rainfallMm: row.rainfall_mm,
    anomalyPct: row.rainfall_anomaly_pct,
    normalPer5DaysMm: normal,
    pctUse: rainfallPctUse(normal),
  };
}

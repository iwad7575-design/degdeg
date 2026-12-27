import type { DataSourceId } from "./types";

/**
 * How old each cached reading may get. Safe to import from client components:
 * the AI pipeline and the UI must agree on what "old" means.
 *
 * Past staleAfterDays a reading is still used, but the AI is told it is old and
 * the UI shows a badge. Past excludeAfterDays the AI never sees it. Without
 * this, every drought assessment from 8 to 27 December 2026 used rainfall from
 * 21-25 November and most called it recent (see docs/data-sources.md).
 *
 * open-meteo is absent on purpose: it is fetched live for each assessment.
 */
export type CachedSourceId = Exclude<DataSourceId, "open-meteo">;

type FreshnessLimit = {
  measuredFrom: "periodStart" | "periodEnd";
  staleAfterDays: number;
  excludeAfterDays: number;
};

export const FRESHNESS_LIMITS: Record<CachedSourceId, FreshnessLimit> = {
  "chirps-rainfall": { measuredFrom: "periodEnd", staleAfterDays: 10, excludeAfterDays: 15 },
  "ndvi-eviirs": { measuredFrom: "periodEnd", staleAfterDays: 15, excludeAfterDays: 30 },
  // ICPAC normally publishes 3-13 weeks after a dekad begins, so most readings
  // are labelled old and only an abnormal delay excludes one.
  "icpac-cdi": { measuredFrom: "periodStart", staleAfterDays: 30, excludeAfterDays: 100 },
  // A forecast is old as soon as the day it describes has passed. Keep
  // excludeAfterDays in step with MAX_DAYS_PAST_VALID_DATE in ingest_glofas.py.
  "glofas-discharge": { measuredFrom: "periodEnd", staleAfterDays: 0, excludeAfterDays: 2 },
};

export type Freshness = "current" | "stale" | "expired";
export type ReadingAge = { ageDays: number; freshness: Freshness };

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole UTC calendar days from `isoDate` to `now`. Negative for a future date. */
export function daysSince(isoDate: string, now: Date = new Date()): number {
  const from = Date.parse(isoDate.slice(0, 10));
  const today = Date.parse(now.toISOString().slice(0, 10));
  return Math.round((today - from) / DAY_MS);
}

/** Null for a source with no age limit (open-meteo). */
export function readingAge(
  sourceId: string,
  period: { periodStart: string; periodEnd: string },
  now: Date = new Date(),
): ReadingAge | null {
  if (!(sourceId in FRESHNESS_LIMITS)) return null;
  const limit = FRESHNESS_LIMITS[sourceId as CachedSourceId];
  const ageDays = daysSince(period[limit.measuredFrom], now);
  const freshness =
    ageDays > limit.excludeAfterDays ? "expired" : ageDays > limit.staleAfterDays ? "stale" : "current";
  return { ageDays, freshness };
}

import "server-only";
import type { DataSource, NormalizedSignal, RegionInput } from "./types";
import { readingAge } from "./freshness";
import { openMeteoSource } from "./openMeteo";
import { icpacSource } from "./icpac";
import { chirpsObservedSource } from "./chirpsObserved";
import { ndviObservedSource } from "./ndviObserved";
import { glofasObservedSource } from "./glofasObserved";

/**
 * Every registered source, in fetch order. Individually enable/disable via
 * DISABLED_DATA_SOURCES (comma-separated source ids) rather than commenting
 * code out -- matches this app's existing env-var-driven config style (e.g.
 * AI_MODEL, ADVISOR_SIMILARITY_THRESHOLD). icpac-cdi, chirps-rainfall,
 * ndvi-eviirs, and glofas-discharge are all fast cache reads (see icpac.ts /
 * chirpsObserved.ts / ndviObserved.ts / glofasObserved.ts) -- safe to call
 * once per woreda alongside open-meteo; the actual raster/zonal-stats/GRIB
 * work for all four happens in separate, off-Vercel pipelines.
 */
const ALL_SOURCES: DataSource[] = [
  openMeteoSource,
  icpacSource,
  chirpsObservedSource,
  ndviObservedSource,
  glofasObservedSource,
];

function disabledSourceIds(): Set<string> {
  const raw = process.env.DISABLED_DATA_SOURCES ?? "";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

export function getEnabledSources(): DataSource[] {
  const disabled = disabledSourceIds();
  return ALL_SOURCES.filter((source) => !disabled.has(source.id));
}

export type SourceFetchOutcome =
  /** `expired` holds readings past their age limit (freshness.ts). They are kept out of `signals` so no caller can use one by accident. */
  | { sourceId: string; status: "ok"; signals: NormalizedSignal[]; expired: NormalizedSignal[] }
  | { sourceId: string; status: "error"; error: string };

/**
 * Calls every enabled source for the given regions, isolating failures per
 * source -- one source erroring (network down, parse failure, whatever)
 * never prevents the others' signals from coming back. Mirrors the existing
 * per-woreda try/catch in app/api/ingest/forecast/route.ts, one level up
 * (per-source instead of per-woreda).
 */
export async function fetchAllSignals(
  regions: RegionInput[],
): Promise<{ signals: NormalizedSignal[]; outcomes: SourceFetchOutcome[] }> {
  const sources = getEnabledSources();
  const outcomes = await Promise.all(
    sources.map(async (source): Promise<SourceFetchOutcome> => {
      try {
        const result = await source.fetchSignals(regions);
        const isExpired = (s: NormalizedSignal) => readingAge(s.sourceId, s)?.freshness === "expired";
        return {
          sourceId: source.id,
          status: "ok",
          signals: result.signals.filter((s) => !isExpired(s)),
          expired: result.signals.filter(isExpired),
        };
      } catch (err) {
        return {
          sourceId: source.id,
          status: "error",
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }),
  );

  const signals = outcomes.flatMap((outcome) => (outcome.status === "ok" ? outcome.signals : []));
  return { signals, outcomes };
}

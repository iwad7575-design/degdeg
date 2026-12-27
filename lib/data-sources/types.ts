import "server-only";
import type { SeasonRainfall } from "./seasonRainfall";

/** Stable identifiers for registered data sources -- extend when a new source is added. */
export type DataSourceId = "open-meteo" | "icpac-cdi" | "chirps-rainfall" | "ndvi-eviirs" | "glofas-discharge";

/**
 * A single normalized observation/forecast reading from one source, for one
 * region, over one validity period. This is the common currency every
 * DataSource speaks so the ingestion route (and eventually the AI
 * prompt-building code) never needs source-specific branching to answer
 * "what did we learn, from where, covering what period."
 */
export type NormalizedSignal = {
  sourceId: DataSourceId;
  /** Free-form but documented per source (e.g. "precipitation_forecast", "combined_drought_indicator") -- not a closed enum, so a new source can introduce a new variable without a type change here. */
  variable: string;
  /** A scalar, a label, or a small named bundle of numbers/strings (e.g. ForecastSummary, or NDVI's {pctOfMean, ndviValue, status: "interim"|"revised"}) -- whatever shape is natural for the variable. */
  value: number | string | Record<string, number | string | SeasonRainfall>;
  unit?: string;
  /** The signal's TRUE validity window -- not necessarily "today". A dekadal reading's period is the dekad it describes, however old that dekad turns out to be by the time it's actually published (see icpac.ts). */
  periodStart: string;
  periodEnd: string;
  spatialRef: { regionId: string; lat: number; lon: number };
  /** Required, human-readable -- shown wherever this signal informs a displayed assessment. The whole point of tracking provenance. */
  attribution: string;
  /** When the SOURCE published this reading, if known and distinct from fetchedAt (ICPAC's dekad files are often published weeks after the dekad they describe -- see docs/data-sources.md). */
  publishedAt?: string;
  /** When Degdeg retrieved it. */
  fetchedAt: string;
  /** Source-specific raw payload, kept for audit (e.g. the full Open-Meteo JSON response). */
  raw?: unknown;
};

export type DataSourceFetchResult = {
  signals: NormalizedSignal[];
  /** Non-fatal per-region issues (e.g. a region outside this source's coverage) -- doesn't fail the whole fetch. */
  warnings?: string[];
};

export type RegionInput = { region_id: string; lat: number; lon: number };

/**
 * A climate/hazard data source Degdeg can ingest from. One module per
 * source (openMeteo.ts, icpac.ts, ...), registered in registry.ts.
 */
export interface DataSource {
  id: DataSourceId;
  /** Human-readable name/attribution, reused verbatim wherever this source's data informs a displayed assessment (Section M honesty rule: name it, don't imply endorsement). */
  displayName: string;
  /**
   * Fetch normalized signals for the given regions. Must not throw for a
   * single region simply lacking data -- return fewer signals (or a
   * warning) instead. Throwing is reserved for a genuine fetch failure
   * (network, auth, malformed response) -- the registry catches that and
   * isolates it to this source, per the existing per-woreda try/catch
   * pattern in app/api/ingest/forecast/route.ts, one level up.
   */
  fetchSignals(regions: RegionInput[]): Promise<DataSourceFetchResult>;
}

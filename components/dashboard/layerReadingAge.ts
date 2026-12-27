import { readingAge, type CachedSourceId, type ReadingAge } from "@/lib/data-sources/freshness";
import type { MapLayerId } from "@/lib/map-layers";

export type ReadingPeriods = {
  chirpsPeriodStart: string | null;
  chirpsPeriodEnd: string | null;
  ndviPeriodStart: string | null;
  ndviPeriodEnd: string | null;
  cdiDekadStart: string | null;
  glofasValidDate: string | null;
};

/** Age of the reading a measurement layer shows for one district. Null for the AI hazard layers and where there is no reading. */
export function layerReadingAge(
  layer: MapLayerId,
  p: ReadingPeriods,
): { sourceId: CachedSourceId; age: ReadingAge | null } | null {
  const of = (sourceId: CachedSourceId, periodStart: string | null, periodEnd: string | null) =>
    periodStart && periodEnd ? { sourceId, age: readingAge(sourceId, { periodStart, periodEnd }) } : null;
  switch (layer) {
    case "rainfall_anomaly":
      return of("chirps-rainfall", p.chirpsPeriodStart, p.chirpsPeriodEnd);
    case "ndvi":
      return of("ndvi-eviirs", p.ndviPeriodStart, p.ndviPeriodEnd);
    case "cdi":
      return of("icpac-cdi", p.cdiDekadStart, p.cdiDekadStart);
    case "glofas":
      return of("glofas-discharge", p.glofasValidDate, p.glofasValidDate);
    default:
      return null;
  }
}

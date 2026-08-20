export type GroundingMethodChange = {
  /** ISO date the change took effect in production. */
  date: string;
  sourceId: string;
  description: string;
};

/**
 * Every material change to how a hazard_states row is grounded -- a new
 * data source added to interpret.ts, or an existing one's underlying
 * sampling method changing (e.g. centroid -> zonal). The weekly outlook's
 * "changes since last week" section compares today's confirmed hazard
 * level against whatever was the latest confirmed level at the start of
 * the reporting period -- if one of these dates falls inside that
 * comparison window, part of the apparent difference may be newly
 * available evidence changing the AI's assessment, not real week-over-week
 * conditions. generateOutlookForCurrentPeriod() checks this list against
 * the comparison window automatically (see its methodChangeCaveats
 * computation) so a bulletin never silently presents a grounding-method
 * artifact as a clean weather-driven trend.
 *
 * Found the hard way: the first-ever outlook (2026-08-13..2026-08-20)
 * reported 120 level changes, and 119 of them turned out to compare a
 * "prior" state grounded only in Open-Meteo + centroid-sampled ICPAC CDI
 * against a "current" state additionally grounded in CHIRPS, NDVI, GloFAS,
 * and zonal-sampled ICPAC CDI -- all of which shipped within hours of each
 * other on 2026-08-16, squarely inside that comparison window. Add every
 * future grounding change here as soon as it ships.
 */
export const GROUNDING_METHOD_CHANGES: GroundingMethodChange[] = [
  {
    date: "2026-08-07",
    sourceId: "icpac-cdi",
    description: "ICPAC Combined Drought Indicator added as a drought-grounding source (originally single-centroid-pixel sampled).",
  },
  {
    date: "2026-08-16",
    sourceId: "chirps-rainfall",
    description: "CHIRPS observed rainfall + anomaly added as a drought-grounding source.",
  },
  {
    date: "2026-08-16",
    sourceId: "icpac-cdi-zonal",
    description:
      "ICPAC CDI ingestion migrated from single-centroid-pixel sampling to true polygon zonal-mean sampling -- comparing a post-migration reading to a pre-migration one is not like-for-like even for the same dekad.",
  },
  {
    date: "2026-08-16",
    sourceId: "ndvi-eviirs",
    description: "NDVI (FEWS NET eVIIRS) vegetation-condition anomaly added as a drought-grounding source.",
  },
  {
    date: "2026-08-16",
    sourceId: "glofas-discharge",
    description: "GloFAS river discharge forecast added as a flood-grounding source for riverine woredas.",
  },
];

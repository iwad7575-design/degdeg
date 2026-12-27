export type GroundingMethodChange = {
  /** ISO date the change took effect in production. */
  date: string;
  /** Last ISO date it applied, for something that lasted a while and then ended. Omit for a lasting change. */
  endDate?: string;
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
  {
    date: "2026-12-08",
    endDate: "2026-12-27",
    sourceId: "chirps-rainfall-stale",
    description:
      "CHIRPS rainfall input was out of date from 8 to 27 December 2026: every drought assessment made in that period used the 21-25 November reading, usually described as recent. A drought level change to, from or within that period may reflect the rainfall data being replaced rather than a change in conditions.",
  },
  {
    date: "2026-12-27",
    sourceId: "reading-age-limits",
    description:
      "Readings past an age limit are no longer given to the AI, and it is told the age of every reading it does get. From 12 December until this change, flood assessments for riverine woredas used a river forecast issued for 9 December.",
  },
  {
    date: "2026-12-27",
    sourceId: "glofas-version-5",
    description:
      "River forecasts switched from GloFAS version 4 to version 5. Version 5 gives much lower discharge on the large rivers and higher discharge on several small ones, so a change in river level or flood level across this date may come from the new model rather than from the river.",
  },
  {
    date: "2026-12-27",
    sourceId: "review-every-warning",
    description:
      "Every warning and emergency now waits for human review before it is published. Before 27 December 2026 only the ones with low AI confidence did. A district with a warning still waiting is missing from the published levels, so fewer warnings after this date does not mean conditions improved.",
  },
  {
    date: "2026-12-27",
    sourceId: "rule-conditions-checked",
    description:
      "Health risks can now only cite an impact rule whose hazard, minimum level and drought duration are met. In December 2026 before this, 84% of citations were for hazards below the rule's minimum level. Far fewer health risks after this date comes from the check, not from better conditions.",
  },
  {
    // The first assessments made with it: the 28 December daily run.
    date: "2026-12-28",
    sourceId: "chirps-dry-season-cutoffs",
    description:
      "Rainfall as a percentage of normal is no longer used for drought where under 3 mm is normal for 5 days, and is treated as unreliable where 3 to 5 mm is normal. In December that covers almost every woreda. Before this, small dry-season differences were read as large deficits, so a lower drought level after this date can come from the new cut-offs and must not be described as an improvement.",
  },
  {
    // Same first run as the cut-offs above.
    date: "2026-12-28",
    sourceId: "chirps-season-total",
    description:
      "Where the 5-day rainfall percentage can't be used, drought assessments now also use the total of the last main rainy season as a percentage of normal. Under 75% can support watch on its own but never warning; a normal or wet season counts against drought. A higher or lower drought level after this date can come from this new evidence rather than from a change in conditions.",
  },
  {
    // First run with it: 29 December, deployed after the 28 December run.
    date: "2026-12-29",
    sourceId: "interpret-temperature-0",
    description:
      "The AI that sets drought and flood levels now runs at temperature 0, so the same data gives the same drought level far more often. In tests on borderline woredas, drought changed in 8 of 30 repeat runs before and 0 of 30 after; flood still changed in 5 of 30. A level that changes across this date in a borderline woreda may come from this setting rather than from conditions.",
  },
  {
    date: "2026-12-29",
    sourceId: "health-risk-checks-fixed",
    description:
      "Health risks are no longer rejected because of two faults. The AI misread each rule's time window by one week, which rejected about 2,380 health risks between July and December 2026 and left many flood warnings with none. Rules DR-06 (excess deaths) and XC-02 (mental health) were rejected even when quoted exactly. This AI step also now runs at temperature 0. More health risks after this date comes from the fix, not from worse conditions.",
  },
  {
    date: "2026-12-29",
    sourceId: "model-version-pinned",
    description:
      "Every AI step that writes or assesses now names a fixed model version (gpt-4.1-2025-04-14) instead of a name that can change. It is the version already in use, so no level should change because of this.",
  },
];

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Changes that could affect a comparison between `start` and `end`. The
 * baseline is the latest assessment made at or before `start`, up to about a
 * day earlier because woredas are assessed once a day. So a period that ended
 * just before `start` still counts.
 */
export function methodChangesInWindow(
  start: Date,
  end: Date,
  changes: GroundingMethodChange[] = GROUNDING_METHOD_CHANGES,
): GroundingMethodChange[] {
  return changes.filter((change) => {
    const from = new Date(change.date);
    if (from > end) return false;
    if (!change.endDate) return from > start;
    const endOfLastDay = new Date(change.endDate).getTime() + DAY_MS;
    return endOfLastDay > start.getTime() - DAY_MS;
  });
}

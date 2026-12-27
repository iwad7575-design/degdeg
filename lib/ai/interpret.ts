import "server-only";
import { zodResponseFormat } from "openai/helpers/zod";
import { createAIClient, AI_MODEL, ASSESSMENT_TEMPERATURE } from "./client";
import { dualHazardAssessmentSchema, type DualHazardAssessment, type HazardAssessment } from "./schemas";
import { describeAIError, invalidOutput, NO_USABLE_ANSWER } from "./callError";
import { logAICall } from "./log";
import { enqueueReview } from "./reviewQueue";
import type { ForecastSummary, RiverBasin } from "../data-sources/openMeteo";
import type { RainfallPctUse } from "../data-sources/rainfallNormal";
import { SEASON_DRY_BELOW_PCT, type RainySeasonId, type SeasonRainfall } from "../data-sources/seasonRainfall";
import { FRESHNESS_LIMITS, type CachedSourceId } from "../data-sources/freshness";

const MAX_ATTEMPTS = 2;

/**
 * A cached ICPAC Combined Drought Indicator reading for this woreda (see
 * lib/data-sources/icpac.ts) -- an ADDITIONAL grounded input for the
 * drought assessment specifically, never a replacement for the Open-Meteo
 * rainfall/temperature signal both hazards still use. Optional: most nights
 * this is present (the cache is usually populated), but a woreda can lack
 * one (cache not yet warm, or the daily ICPAC cron hasn't run) and the
 * pipeline must degrade to Open-Meteo-only, not fail.
 */
export type DroughtIndicatorInput = {
  cdiValue: number;
  cdiClass: string;
  dekadStart: string;
  dekadEnd: string;
  publishedAt: string | null;
  /** How many days ago the dekad this reading describes actually began. */
  daysSinceDekadStart: number;
  /** How many days ago ICPAC actually published this file, if known -- observed to run 3-13 weeks behind dekadStart in practice, not the nominal ~10 days. */
  daysSincePublished: number | null;
};

/**
 * A cached CHIRPS v3 pentadal rainfall reading (true polygon zonal mean, see
 * lib/data-sources/chirpsObserved.ts / scripts/gis/ingest_chirps.py) --
 * observed, not forecast: "what actually fell in the last 5 days," distinct
 * from Open-Meteo's forward-looking 14-day outlook. Drought-only, same as
 * DroughtIndicatorInput -- never relevant to flood. Optional for the same
 * reason: a woreda can lack a cached reading if the daily GitHub Actions job
 * hasn't run yet or CHIRPS hasn't published a newer pentad.
 */
export type RainfallObservedInput = {
  rainfallMm: number;
  /** Percent deviation from the CHPclim2 1991-2020 monthly normal, pro-rated to this pentad's length -- null when no climatology exists yet for this woreda/month. */
  rainfallAnomalyPct: number | null;
  /** Whether the normal is large enough for the percentage to mean anything (lib/data-sources/rainfallNormal.ts). Null when there is no percentage. */
  pctUse: RainfallPctUse | null;
  /** Total of the last main rainy season (lib/data-sources/seasonRainfall.ts). Null outside the dry season, or when a reading is missing. */
  lastSeason: SeasonRainfall | null;
  periodStart: string;
  periodEnd: string;
  publishedAt: string | null;
  /** Days since the pentad ended. */
  ageDays: number;
};

/**
 * A cached FEWS NET eVIIRS NDVI reading (true polygon zonal mean, see
 * lib/data-sources/ndviObserved.ts / scripts/gis/ingest_ndvi.py) --
 * observed vegetation condition, drought-only like the other two additional
 * signals. Direct evidence for the rangeland/milk-deficit pathway (DR-04)
 * and a corroborating (or contradicting) signal for DR-01's admissions
 * pathway, distinct from rainfall: vegetation integrates weeks of prior
 * moisture and grazing pressure, so it can diverge from what CHIRPS/CDI say
 * about recent rainfall alone. `status` reflects that this specific source
 * revises itself after publication (~1 day interim, ~30 days to settle) --
 * carried through so the model (and the UI) can see whether a reading is
 * still provisional.
 */
export type NdviObservedInput = {
  /** FEWS NET's own precomputed percent-of-(2012-2021-mean) -- the primary signal, not derived by Degdeg. */
  pctOfMean: number | null;
  /** Decoded raw NDVI (-1 to 1 range), carried for context/audit -- pctOfMean drives the reasoning, not this. */
  ndviValue: number | null;
  periodStart: string;
  periodEnd: string;
  status: "interim" | "revised";
  /** Days since the dekad ended. */
  ageDays: number;
};

/**
 * Static, one-time HydroRIVERS spatial join (scripts/gis/tag_riverine_woredas.py,
 * see supabase/migrations/20260818090000_riverine_woredas.sql) -- FLOOD
 * context, never drought. Unlike the other additional inputs, this is not a
 * per-run fetched signal (it doesn't change run to run), so it isn't part of
 * the dataSources honesty-check machinery -- it's structural context about
 * the woreda itself, the same category as its name or region_id.
 */
export type RiverContext = {
  isRiverine: boolean;
  basin: RiverBasin | null;
  maxStreamOrder: number | null;
  maxDischargeCms: number | null;
};

/**
 * A cached GloFAS river discharge forecast reading (dominant-reach value,
 * 5x5-neighborhood-max snapped -- see lib/data-sources/glofasObserved.ts /
 * scripts/gis/ingest_glofas.py). FLOOD-only, riverine woredas only -- a
 * non-riverine woreda never has one of these.
 *
 * TWO MODES, keyed on whether returnPeriodClass is set:
 *   - THRESHOLD MODE (returnPeriodClass non-null): classified against
 *     Degdeg-fitted Gumbel/L-moments return-period thresholds (2/5/20-year,
 *     from GloFAS-ERA5 annual maxima). The model is given the class only,
 *     never the raw discharge number -- per the original design, a raw
 *     number invites the model to eyeball-judge "high or low" without a
 *     real basis, whereas the class IS the meaningful signal.
 *   - INTERIM MODE (returnPeriodClass null -- the current state as of
 *     2026-08-19, since the historical download needed to fit thresholds is
 *     still in progress, see scripts/gis/compute_glofas_thresholds.py):
 *     dischargeCms + longTermAverageCms (regions.river_max_discharge_cms)
 *     ARE shown, framed explicitly as "Nx the long-term average," and the
 *     model is explicitly instructed this is NOT a return-period
 *     comparison. This is a deliberate, explicit exception to the
 *     no-raw-number rule above, authorized specifically to unblock the rest
 *     of the pipeline while threshold fitting is still in progress -- once
 *     thresholds exist for a woreda, its readings naturally switch back to
 *     threshold mode with no code change needed here.
 *
 * NOTE: in EITHER mode, this currently informs flood REASONING and
 * dataSources citation only. It does NOT relax floodConfidenceHonest's
 * low-confidence floor below -- that change (medium confidence for riverine
 * woredas with a usable GloFAS signal) is a separate, explicitly gated step
 * pending dashboard-badge/methodology-text approval, deliberately not done
 * yet even in threshold mode.
 */
export type GlofasDischargeInput = {
  dischargeCms: number;
  /** regions.river_max_discharge_cms for this reach -- null in the rare case a riverine woreda somehow lacks one. Only used for the INTERIM MODE framing above. */
  longTermAverageCms: number | null;
  returnPeriodClass: "below_2yr" | "2yr_5yr" | "5yr_20yr" | "above_20yr" | null;
  forecastIssuedAt: string;
  validDate: string;
  leadtimeHours: number;
  /** Days since validDate: 0 is today, negative is still ahead. */
  ageDays: number;
};

/** The newest reading a source has, withheld because it is past its age limit. */
export type ExcludedReading = { sourceId: CachedSourceId; ageDays: number };

export type InterpretInput = {
  regionId: string;
  regionName: string;
  forecastSummary: ForecastSummary;
  /** Free-text bulletin entered in the admin panel (ICPAC/FEWS NET/DPPB). Not yet wired — M4. */
  manualBulletinText?: string;
  droughtIndicator?: DroughtIndicatorInput;
  rainfallObserved?: RainfallObservedInput;
  ndviObserved?: NdviObservedInput;
  riverContext?: RiverContext;
  glofasDischarge?: GlofasDischargeInput;
  excludedReadings?: ExcludedReading[];
};

export type DualHazardResult = {
  drought: HazardAssessment;
  flood: HazardAssessment;
};

export type InterpretResult =
  | { status: "ok"; assessments: DualHazardResult }
  | { status: "escalated"; reviewQueueId: string };

/** Told to the model for every reading, so it never has to guess how current one is. */
function ageText(sourceId: CachedSourceId, ageDays: number): string {
  const isForecast = sourceId === "glofas-discharge";
  if (isForecast && ageDays <= 0) {
    return ageDays === 0 ? "This forecast is for today." : `This forecast is for ${-ageDays} day(s) from now.`;
  }
  const age = isForecast
    ? `This forecast is for a date that passed ${ageDays} day(s) ago.`
    : `This reading is ${ageDays} days old.`;
  if (ageDays <= FRESHNESS_LIMITS[sourceId].staleAfterDays) return age;
  return `${age} It is OLD: treat it as background context, not a live measurement. Your reasoning MUST state its age in days and MUST NOT call it recent, latest or current.`;
}

/** Why a source has no reading: withheld as too old, or none stored at all. The model must not present the first as the second. */
function missingReadingText(input: InterpretInput, sourceId: CachedSourceId, name: string, noneText: string): string {
  const excluded = input.excludedReadings?.find((r) => r.sourceId === sourceId);
  if (!excluded) return noneText;
  return `The newest ${name} for this woreda is ${excluded.ageDays} days old, past this system's ${FRESHNESS_LIMITS[sourceId].excludeAfterDays}-day limit, so it has been withheld. Say in your reasoning that no up-to-date ${name} was available, and do not cite "${sourceId}" in dataSources.`;
}

const SEASON_NAMES: Record<RainySeasonId, string> = {
  gu: "Gu, March-May",
  karan: "Karan, July-September",
  deyr: "Deyr, October-December",
};

function lastSeasonText(s: SeasonRainfall, watchIsHighest: boolean): string[] {
  const isDry = s.pctOfNormal < SEASON_DRY_BELOW_PCT;
  return [
    "",
    "DROUGHT-SPECIFIC ADDITIONAL INPUT — total rainfall of the last main rainy season (CHIRPS, observed):",
    `Last main rainy season (${SEASON_NAMES[s.season]}): ${s.rainfallMm.toFixed(0)}mm fell from ${s.firstDay} to ${s.lastDay}, ${s.pctOfNormal.toFixed(0)}% of the 1991-2020 normal for the same days (${s.normalMm.toFixed(0)}mm). This season normally brings ${s.shareOfYearPct.toFixed(0)}% of the year's rain in this woreda. Unlike a dry-season 5-day percentage, this one is reliable.`,
    isDry
      ? `That is a poor season (below ${SEASON_DRY_BELOW_PCT}% of normal). It is evidence of drought that lasts into the dry season, because pasture, wells and berkads were not refilled, even though dry weather is normal now. It can support 'watch' by itself, but it must play no part in a 'warning' or 'emergency': choose those only if the other evidence would justify them had you never seen this total. Do not add this total to an old or weak CDI reading to reach 'warning'.`
      : `That is not a poor season (${SEASON_DRY_BELOW_PCT}% of normal or more), so it does not support a drought level, and the nearer to or above normal it is, the more it counts against one.`,
    ...(watchIsHighest
      ? ["Without this total, the other evidence for this woreda did not justify 'warning'. The highest drought level you may choose is therefore 'watch'."]
      : []),
    "Weigh it together with vegetation, which shows current conditions. Your drought reasoning MUST name the season, state this percentage and say how it affected the level.",
  ];
}

/** Below this, vegetation counts as "below normal" -- the same cut-off as the map legend (NDVI_BUCKETS). */
const NDVI_BELOW_NORMAL_PCT = 90;

function hasOtherDroughtSignal(input: InterpretInput): boolean {
  const cdi = input.droughtIndicator?.cdiClass;
  const ndvi = input.ndviObserved?.pctOfMean ?? null;
  return (
    cdi === "watch" ||
    cdi === "warning" ||
    cdi === "alert" ||
    (ndvi !== null && ndvi < NDVI_BELOW_NORMAL_PCT) ||
    Boolean(input.manualBulletinText)
  );
}

/**
 * The model never sees a percentage that must not count: one with too small a
 * normal, or an unreliable one that nothing else supports. Withholding it is
 * what guarantees it is never the sole reason for a level; asking would not.
 */
function isRainfallPctWithheld(input: InterpretInput): boolean {
  const use = input.rainfallObserved?.pctUse;
  return use === "ignored" || (use === "unreliable" && !hasOtherDroughtSignal(input));
}

function buildPrompt(input: InterpretInput, watchIsHighest = false): { system: string; user: string } {
  const system = [
    "You are the hazard-interpretation stage (Stage 1) of Degdeg, a climate-health early warning system for the Somali Region of Ethiopia.",
    "Read the 14-day forecast data for one woreda and produce TWO independent structured hazard assessments: one for drought, one for flood. Every woreda gets both, every run — never skip either one just because the signal for it is weak.",
    "",
    "General rules:",
    "- level (low/watch/warning/emergency) for EACH hazard must reflect the severity implied by the data, not a guess. 'low' is a valid, honest answer when the data doesn't support anything higher — it is not the same as skipping the hazard.",
    "- confidence must be 'low' whenever the forecast signal is weak, ambiguous, short-range only, or conflicts with the manual bulletin.",
    "- reasoning must cite the concrete numbers from the forecast summary you were given, separately for each hazard. Never invent figures.",
    "- Every reading below states its age in days. Never describe a reading as more current than that age.",
    "- dataSources must list every input that actually informed that hazard's assessment: \"open-meteo\" always (both hazards get it), and \"icpac-cdi\"/\"chirps-rainfall\"/\"ndvi-eviirs\" ONLY for drought, and ONLY when that reading is provided below AND you actually used it. Never list a source you weren't given.",
    "",
    "FLOOD-SPECIFIC CONSTRAINT — read carefully, this is a hard limit on what the flood assessment can honestly claim:",
    "This system has NO real flood-specific data source. You only have Open-Meteo local point rainfall (total precipitation, max daily precipitation, days over the heavy-rain threshold, and the longest run of consecutive wet days). You do NOT have upstream river discharge, catchment, or hydrological routing data — real riverine flooding on rivers such as the Shabelle or Fafan depends on upstream conditions this system cannot observe.",
    "- confidence for flood MUST always be 'low'. Never report medium or high confidence for flood, no matter how strong the local rainfall signal looks — local rainfall alone cannot confirm riverine flood risk.",
    "- flood reasoning MUST say explicitly that the assessment is based on local rainfall forecast only, naming the specific figures used (total precipitation, days with heavy rain, and/or consecutive wet days), and MUST state that it does not reflect upstream or riverine conditions.",
    "- flood level may still be low/watch/warning/emergency based on how strong the LOCAL rain signal is (intense local rain can cause flash flooding independent of river systems) — but confidence stays low regardless, since local rain alone cannot confirm actual flooding.",
    "- flood dataSources must be exactly [\"open-meteo\"], UNLESS a GloFAS river discharge reading is provided below (see FLOOD-SPECIFIC ADDITIONAL INPUT), in which case it must be exactly [\"open-meteo\", \"glofas-discharge\"] when you actually used that reading. The CDI is an agricultural drought indicator and is never relevant to flood.",
  ];

  // River context is structural fact about the woreda (HydroRIVERS spatial
  // join, see lib/data-sources/openMeteo.ts's WoredaCentroid), not a
  // per-run signal -- always stated when available, never optional-if-used
  // the way the drought-only additional inputs are, and never contributes
  // to dataSources (nothing to cite per-run; see RiverContext's doc comment).
  if (input.riverContext) {
    const r = input.riverContext;
    if (r.isRiverine) {
      const basinName = r.basin && r.basin !== "other" ? r.basin.charAt(0).toUpperCase() + r.basin.slice(1) : null;
      const basinText = basinName
        ? `the ${basinName} river system`
        : "a major river (specific name not confidently determined from available data)";
      system.push(
        "",
        "FLOOD RIVER CONTEXT:",
        `This woreda has ${basinText} running through it (HydroRIVERS Strahler stream order ${r.maxStreamOrder}, modeled long-term average discharge ~${r.maxDischargeCms?.toFixed(0)} m3/s). Riverine flooding here genuinely depends on upstream discharge conditions this system does not observe — your flood reasoning MUST say explicitly that this woreda sits on a major river and that upstream/riverine conditions are a real unobserved risk factor, not just repeat the generic local-rainfall-only caveat without naming the river.`,
      );
    } else {
      system.push(
        "",
        "FLOOD RIVER CONTEXT:",
        "This woreda has no major river network intersecting it (per HydroRIVERS). Flood risk here is realistically flash-flood-from-local-rainfall only — your flood reasoning should say so plainly, rather than gesturing at upstream or riverine conditions that don't meaningfully apply to this specific woreda.",
      );
    }
  }

  if (input.glofasDischarge) {
    const g = input.glofasDischarge;
    const age = ageText("glofas-discharge", g.ageDays);
    if (g.returnPeriodClass) {
      const classText: Record<Exclude<GlofasDischargeInput["returnPeriodClass"], null>, string> = {
        below_2yr: "below the 2-year return-period threshold — normal/low flow",
        "2yr_5yr": "between the 2-year and 5-year return-period thresholds — elevated flow",
        "5yr_20yr": "between the 5-year and 20-year return-period thresholds — high flow",
        above_20yr: "above the 20-year return-period threshold — extreme flow",
      };
      system.push(
        "",
        "FLOOD-SPECIFIC ADDITIONAL INPUT — GloFAS river discharge forecast (upstream, riverine):",
        `This woreda's dominant river reach is forecast to be ${classText[g.returnPeriodClass]} on ${g.validDate} (forecast issued ${g.forecastIssuedAt}, +${g.leadtimeHours}h leadtime). ${age} Return-period thresholds were fitted by Degdeg from the GloFAS-ERA5 reanalysis (Gumbel distribution via L-moments), the same method GloFAS's own documentation uses — you are given the return-period CLASS, not a raw discharge number, because the class is the meaningful signal.`,
        "This is real upstream/riverine information this system did not previously have for this woreda. Your flood reasoning MUST name the return-period class explicitly (do not just say 'GloFAS data was used' — say what it showed). Despite this being real upstream information, flood confidence MUST STILL be 'low' for now — this reflects current system policy pending a separate review, not a limitation of the GloFAS data itself; do not report medium or high confidence for flood yet even with this reading. flood dataSources MUST include \"glofas-discharge\" when you use this reading.",
      );
    } else {
      const ratioText =
        g.longTermAverageCms !== null && g.longTermAverageCms > 0
          ? `${(g.dischargeCms / g.longTermAverageCms).toFixed(1)}x this reach's HydroRIVERS long-term average discharge (${g.longTermAverageCms.toFixed(0)} m3/s)`
          : "no long-term average available for comparison";
      system.push(
        "",
        "FLOOD-SPECIFIC ADDITIONAL INPUT — GloFAS river discharge forecast (upstream, riverine, INTERIM — no return-period thresholds computed yet):",
        `This woreda's dominant river reach is forecast at ${g.dischargeCms.toFixed(1)} m3/s on ${g.validDate} (forecast issued ${g.forecastIssuedAt}, +${g.leadtimeHours}h leadtime) — ${ratioText}. ${age}`,
        "Degdeg has not yet computed Gumbel/L-moments return-period thresholds for this river (the historical reanalysis fitting is still in progress) — this is a raw discharge-vs-long-term-average comparison, NOT a return-period/threshold comparison. Your flood reasoning MUST state that explicitly (e.g. that this is not compared against a return-period threshold), never implying an X-year return period you don't actually have. This is still real upstream/riverine information this system did not previously have for this woreda — name the actual multiple in your reasoning. Despite this, flood confidence MUST STILL be 'low' for now — this reflects current system policy pending a separate review, not a limitation of the GloFAS data itself. flood dataSources MUST include \"glofas-discharge\" when you use this reading.",
      );
    }
  } else if (input.riverContext?.isRiverine) {
    system.push(
      "",
      missingReadingText(
        input,
        "glofas-discharge",
        "GloFAS river discharge forecast",
        "No GloFAS river discharge forecast is cached for this woreda yet, despite it being riverine — do not cite \"glofas-discharge\" in flood dataSources.",
      ),
      "Fall back to the local-rainfall-only flood reasoning above.",
    );
  }

  if (input.droughtIndicator) {
    const d = input.droughtIndicator;
    system.push(
      "",
      "DROUGHT-SPECIFIC ADDITIONAL INPUT — ICPAC Combined Drought Indicator (CDI):",
      `A CDI reading is provided below for this woreda: class "${d.cdiClass}" (raw value ${d.cdiValue}/14), describing the dekad ${d.dekadStart} to ${d.dekadEnd}.`,
      `It is currently ${d.daysSinceDekadStart} days after that dekad began${d.daysSincePublished !== null ? `, and ${d.daysSincePublished} days since ICPAC actually published it` : " (publish date unknown)"}. ${ageText("icpac-cdi", d.daysSinceDekadStart)}`,
      "The CDI is a purpose-built agricultural drought indicator (combines rainfall, soil moisture, and vegetation anomalies) — when it is reasonably current, weight it heavily for the DROUGHT assessment specifically, more authoritative than short-range rainfall alone for detecting an already-developing drought. Your drought reasoning MUST explicitly state whether and how this reading informed your assessment (including if you judged it too stale to weight heavily), and drought dataSources MUST include \"icpac-cdi\".",
    );
  } else {
    system.push(
      "",
      missingReadingText(
        input,
        "icpac-cdi",
        "ICPAC Combined Drought Indicator reading",
        "No ICPAC Combined Drought Indicator reading is available for this woreda right now — do not cite \"icpac-cdi\" in drought dataSources.",
      ),
    );
  }

  if (input.rainfallObserved) {
    const r = input.rainfallObserved;
    const anomalyText = isRainfallPctWithheld(input)
      ? null
      : r.rainfallAnomalyPct !== null
        ? `${r.rainfallAnomalyPct.toFixed(0)}% relative to the 1991-2020 monthly normal (CHPclim2), pro-rated to this pentad's length`
        : "no anomaly available yet (climatology not yet computed for this woreda/month)";
    system.push(
      "",
      "DROUGHT-SPECIFIC ADDITIONAL INPUT — CHIRPS observed rainfall (satellite+station, not a forecast):",
      `${r.rainfallMm.toFixed(1)}mm actually fell over ${r.periodStart} to ${r.periodEnd} (a 5-day CHIRPS pentad)${anomalyText === null ? "" : `, an anomaly of ${anomalyText}`}. ${ageText("chirps-rainfall", r.ageDays)}`,
      "This is an OBSERVATION of what already fell, not a forecast — distinct from the Open-Meteo 14-day outlook above.",
      anomalyText === null
        ? "Very little rain is normal for this woreda at this time of year, so no percentage of normal is given: it would be misleading. Little or no rain, observed or forecast, is expected in this season and is NOT evidence of drought by itself. Do not call this reading a deficit, below normal or low for the season, and do not state or estimate a percentage for it. Any drought level above 'low' needs other evidence: the CDI, vegetation, a bulletin or the last rainy season's total."
        : r.pctUse === "unreliable"
          ? "This percentage is UNRELIABLE: so little rain is normal for this woreda at this time of year that a few millimetres change it a lot. If you mention it, call it unreliable. It must not be the main reason for any drought level."
          : "Weight it for the DROUGHT assessment specifically as evidence of already-occurring rainfall deficit or surplus.",
      "Your drought reasoning MUST explicitly state whether and how this reading informed your assessment, and drought dataSources MUST include \"chirps-rainfall\".",
      ...(r.lastSeason ? lastSeasonText(r.lastSeason, watchIsHighest) : []),
    );
  } else {
    system.push(
      "",
      missingReadingText(
        input,
        "chirps-rainfall",
        "CHIRPS observed-rainfall reading",
        "No CHIRPS observed-rainfall reading is available for this woreda right now — do not cite \"chirps-rainfall\" in drought dataSources.",
      ),
    );
  }

  const ndviPctOfMean = input.ndviObserved?.pctOfMean;
  if (input.ndviObserved && ndviPctOfMean !== null && ndviPctOfMean !== undefined) {
    const n = input.ndviObserved;
    const revisionNote =
      n.status === "interim"
        ? " This reading is provisional (published ~1 day after the dekad ended) and may still be revised over the following weeks — treat it as a real but not fully finalized signal."
        : " This reading has already been through FEWS NET's revision pass and is more settled than a same-week interim reading would be.";
    system.push(
      "",
      "DROUGHT-SPECIFIC ADDITIONAL INPUT — FEWS NET eVIIRS vegetation condition (NDVI, observed, not forecast):",
      `Vegetation over ${n.periodStart} to ${n.periodEnd} is at ${ndviPctOfMean.toFixed(0)}% of its 2012-2021 normal for this time of year${n.ndviValue !== null ? ` (raw NDVI ${n.ndviValue.toFixed(2)})` : ""}. ${ageText("ndvi-eviirs", n.ageDays)}${revisionNote}`,
      "Vegetation condition integrates weeks of prior moisture and grazing pressure — it does NOT always move in lockstep with the most recent rainfall reading, and that is informative, not noise. If vegetation condition AGREES with what rainfall/CDI already indicate, say so and let it strengthen your confidence. If it DISAGREES (e.g. rainfall looks normal but vegetation is depressed, suggesting a longer dry spell than recent rain alone would show; or vegetation looks fine despite a recent rainfall deficit, suggesting stored soil moisture is still buffering conditions), you MUST address that discrepancy explicitly in your drought reasoning — explain which signal you weighted more heavily and why, rather than defaulting to whichever input you read first or silently dropping the disagreement. Your drought reasoning MUST explicitly state whether and how this reading informed your assessment, and drought dataSources MUST include \"ndvi-eviirs\".",
    );
  } else {
    system.push(
      "",
      missingReadingText(
        input,
        "ndvi-eviirs",
        "FEWS NET NDVI reading",
        "No FEWS NET NDVI reading is available for this woreda right now — do not cite \"ndvi-eviirs\" in drought dataSources.",
      ),
    );
  }

  const user = [
    `Woreda: ${input.regionName} (region_id ${input.regionId})`,
    `14-day Open-Meteo forecast summary (retrieved now, 0 days old): ${JSON.stringify(input.forecastSummary)}`,
    input.droughtIndicator
      ? `ICPAC Combined Drought Indicator: ${JSON.stringify(input.droughtIndicator)}`
      : "No ICPAC Combined Drought Indicator reading available.",
    input.rainfallObserved
      ? `CHIRPS observed rainfall: ${JSON.stringify(
          isRainfallPctWithheld(input) ? { ...input.rainfallObserved, rainfallAnomalyPct: undefined, pctUse: undefined } : input.rainfallObserved,
        )}`
      : "No CHIRPS observed-rainfall reading available.",
    input.ndviObserved && input.ndviObserved.pctOfMean !== null
      ? `FEWS NET NDVI vegetation condition: ${JSON.stringify(input.ndviObserved)}`
      : "No FEWS NET NDVI reading available.",
    input.riverContext
      ? `River context (HydroRIVERS, static): ${JSON.stringify(input.riverContext)}`
      : "No river context available for this woreda.",
    input.glofasDischarge
      ? `GloFAS river discharge forecast (return-period class only): ${JSON.stringify(input.glofasDischarge)}`
      : "No GloFAS river discharge forecast available.",
    input.manualBulletinText
      ? `Manual bulletin from admin panel: ${input.manualBulletinText}`
      : "No manual bulletin on file for this woreda.",
    "Produce one assessment for drought and one for flood, both grounded in the data above.",
  ].join("\n");

  return { system: system.join("\n"), user };
}

function toAssessments(parsed: DualHazardAssessment): DualHazardResult {
  return {
    drought: { hazard: "drought", ...parsed.drought },
    flood: { hazard: "flood", ...parsed.flood },
  };
}

const isAboveWatch = (level: string) => level === "warning" || level === "emergency";

/**
 * AI Stage 1 — interpret. See docs/impact-rules-v1.md Part A.
 *
 * A poor rainy season may support watch but never warning. Telling the model
 * so was not enough: on 27 December 2026 it raised four woredas to warning by
 * adding the season to a 77-day-old CDI. So a warning reached with a poor
 * season is assessed again without it, and stands only if it is reached again.
 */
export async function interpretHazard(input: InterpretInput): Promise<InterpretResult> {
  const result = await interpretOnce(input);
  const season = input.rainfallObserved?.lastSeason;
  if (
    result.status !== "ok" ||
    !input.rainfallObserved ||
    !season ||
    season.pctOfNormal >= SEASON_DRY_BELOW_PCT ||
    !isAboveWatch(result.assessments.drought.level)
  ) {
    return result;
  }

  const withoutSeason = await interpretOnce({
    ...input,
    rainfallObserved: { ...input.rainfallObserved, lastSeason: null },
  });
  if (withoutSeason.status !== "ok" || isAboveWatch(withoutSeason.assessments.drought.level)) {
    return withoutSeason;
  }
  return interpretOnce(input, true);
}

async function interpretOnce(input: InterpretInput, watchIsHighest = false): Promise<InterpretResult> {
  const client = createAIClient();
  const { system, user } = buildPrompt(input, watchIsHighest);
  const prompt = `${system}\n\n${user}`;
  const failedAttempts: unknown[] = [];
  let lastFailure: string | undefined;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let parsed: DualHazardAssessment | null = null;
    let callError: string | null = null;
    let rawResponse: string;

    try {
      const response = await client.chat.completions.parse({
        model: AI_MODEL,
        temperature: ASSESSMENT_TEMPERATURE,
        max_completion_tokens: 2048,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: zodResponseFormat(dualHazardAssessmentSchema, "dual_hazard_assessment"),
      });
      parsed = response.choices[0]?.message?.parsed ?? null;
      rawResponse = JSON.stringify(response);
    } catch (err) {
      rawResponse = JSON.stringify({ error: err instanceof Error ? err.message : String(err) });
      callError = describeAIError(err);
    }

    // Schema validity alone isn't enough: the model could return a
    // structurally valid row that still claims confidence/sources it has no
    // basis for. Enforced here, not just prompted, the same way
    // anticipate.ts checks citation grounding rather than trusting the
    // prompt alone.
    const floodConfidenceHonest = parsed === null || parsed.flood.confidence === "low";
    const floodDataSourcesHonest =
      parsed === null ||
      (parsed.flood.dataSources.includes("open-meteo") &&
        parsed.flood.dataSources.every((s) => s === "open-meteo" || s === "glofas-discharge"));
    const floodGlofasCitationHonest =
      parsed === null ||
      (input.glofasDischarge
        ? parsed.flood.dataSources.includes("glofas-discharge")
        : !parsed.flood.dataSources.includes("glofas-discharge"));
    const droughtCdiCitationHonest =
      parsed === null ||
      (input.droughtIndicator
        ? parsed.drought.dataSources.includes("icpac-cdi")
        : !parsed.drought.dataSources.includes("icpac-cdi"));
    const droughtChirpsCitationHonest =
      parsed === null ||
      (input.rainfallObserved
        ? parsed.drought.dataSources.includes("chirps-rainfall")
        : !parsed.drought.dataSources.includes("chirps-rainfall"));
    const ndviProvided = Boolean(input.ndviObserved && input.ndviObserved.pctOfMean !== null);
    const droughtNdviCitationHonest =
      parsed === null ||
      (ndviProvided
        ? parsed.drought.dataSources.includes("ndvi-eviirs")
        : !parsed.drought.dataSources.includes("ndvi-eviirs"));
    // Checked here because the prompt can only ask for it. interpretHazard()
    // covers a poor season that adds to other evidence.
    const droughtLevelBacked =
      parsed === null ||
      !isAboveWatch(parsed.drought.level) ||
      (!watchIsHighest && (!input.rainfallObserved?.lastSeason || hasOtherDroughtSignal(input)));
    const ok =
      parsed !== null &&
      floodConfidenceHonest &&
      floodDataSourcesHonest &&
      floodGlofasCitationHonest &&
      droughtCdiCitationHonest &&
      droughtChirpsCitationHonest &&
      droughtNdviCitationHonest &&
      droughtLevelBacked;

    const failure = ok
      ? undefined
      : !parsed
        ? (callError ?? NO_USABLE_ANSWER)
        : invalidOutput(
            !floodConfidenceHonest
              ? "flood confidence not low"
              : !floodDataSourcesHonest
                ? "flood cited a data source other than open-meteo/glofas-discharge"
                : !floodGlofasCitationHonest
                  ? "flood dataSources didn't match whether a GloFAS discharge reading was actually provided"
                  : !droughtCdiCitationHonest
                    ? "drought dataSources didn't match whether a CDI reading was actually provided"
                    : !droughtChirpsCitationHonest
                      ? "drought dataSources didn't match whether a CHIRPS rainfall reading was actually provided"
                      : !droughtNdviCitationHonest
                        ? "drought dataSources didn't match whether an NDVI reading was actually provided"
                        : "drought was above watch without enough evidence besides the season total",
          );

    await logAICall({
      stage: "interpret",
      regionId: input.regionId,
      model: AI_MODEL,
      prompt,
      rawResponse,
      validationResult: ok
        ? attempt === 1
          ? "valid"
          : "retry_valid"
        : attempt === 1
          ? "invalid"
          : "retry_invalid",
      error: failure,
    });

    if (ok && parsed) {
      return { status: "ok", assessments: toAssessments(parsed) };
    }

    failedAttempts.push({ attempt, rawResponse, reason: failure });
    lastFailure = failure;
  }

  await logAICall({
    stage: "interpret",
    regionId: input.regionId,
    model: AI_MODEL,
    prompt,
    rawResponse: null,
    validationResult: "escalated",
    error: lastFailure,
  });

  const reviewQueueId = await enqueueReview({
    stage: "interpret",
    regionId: input.regionId,
    reason: `AI Stage 1 failed twice. ${lastFailure}`,
    payload: { input, failedAttempts },
  });

  return { status: "escalated", reviewQueueId };
}

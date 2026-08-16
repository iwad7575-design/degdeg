import "server-only";
import { zodResponseFormat } from "openai/helpers/zod";
import { createAIClient, AI_MODEL } from "./client";
import { dualHazardAssessmentSchema, type DualHazardAssessment, type HazardAssessment } from "./schemas";
import { logAICall } from "./log";
import { enqueueReview } from "./reviewQueue";
import type { ForecastSummary, RiverBasin } from "../data-sources/openMeteo";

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
  periodStart: string;
  periodEnd: string;
  publishedAt: string | null;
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
};

export type DualHazardResult = {
  drought: HazardAssessment;
  flood: HazardAssessment;
};

export type InterpretResult =
  | { status: "ok"; assessments: DualHazardResult }
  | { status: "escalated"; reviewQueueId: string };

const STALE_CDI_THRESHOLD_DAYS = 30;

function buildPrompt(input: InterpretInput): { system: string; user: string } {
  const system = [
    "You are the hazard-interpretation stage (Stage 1) of Degdeg, a climate-health early warning system for the Somali Region of Ethiopia.",
    "Read the 14-day forecast data for one woreda and produce TWO independent structured hazard assessments: one for drought, one for flood. Every woreda gets both, every run — never skip either one just because the signal for it is weak.",
    "",
    "General rules:",
    "- level (low/watch/warning/emergency) for EACH hazard must reflect the severity implied by the data, not a guess. 'low' is a valid, honest answer when the data doesn't support anything higher — it is not the same as skipping the hazard.",
    "- confidence must be 'low' whenever the forecast signal is weak, ambiguous, short-range only, or conflicts with the manual bulletin.",
    "- reasoning must cite the concrete numbers from the forecast summary you were given, separately for each hazard. Never invent figures.",
    "- dataSources must list every input that actually informed that hazard's assessment: \"open-meteo\" always (both hazards get it), and \"icpac-cdi\"/\"chirps-rainfall\"/\"ndvi-eviirs\" ONLY for drought, and ONLY when that reading is provided below AND you actually used it. Never list a source you weren't given.",
    "",
    "FLOOD-SPECIFIC CONSTRAINT — read carefully, this is a hard limit on what the flood assessment can honestly claim:",
    "This system has NO real flood-specific data source. You only have Open-Meteo local point rainfall (total precipitation, max daily precipitation, days over the heavy-rain threshold, and the longest run of consecutive wet days). You do NOT have upstream river discharge, catchment, or hydrological routing data — real riverine flooding on rivers such as the Shabelle or Fafan depends on upstream conditions this system cannot observe.",
    "- confidence for flood MUST always be 'low'. Never report medium or high confidence for flood, no matter how strong the local rainfall signal looks — local rainfall alone cannot confirm riverine flood risk.",
    "- flood reasoning MUST say explicitly that the assessment is based on local rainfall forecast only, naming the specific figures used (total precipitation, days with heavy rain, and/or consecutive wet days), and MUST state that it does not reflect upstream or riverine conditions.",
    "- flood level may still be low/watch/warning/emergency based on how strong the LOCAL rain signal is (intense local rain can cause flash flooding independent of river systems) — but confidence stays low regardless, since local rain alone cannot confirm actual flooding.",
    "- flood dataSources must be exactly [\"open-meteo\"] — the CDI is an agricultural drought indicator and is never relevant to flood.",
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

  if (input.droughtIndicator) {
    const d = input.droughtIndicator;
    const staleWarning =
      d.daysSinceDekadStart > STALE_CDI_THRESHOLD_DAYS
        ? ` This reading is ${d.daysSinceDekadStart} days old, well past its 10-day (dekadal) design cadence — treat it as background context only, not a live measurement, and say so explicitly in your drought reasoning.`
        : "";
    system.push(
      "",
      "DROUGHT-SPECIFIC ADDITIONAL INPUT — ICPAC Combined Drought Indicator (CDI):",
      `A CDI reading is provided below for this woreda: class "${d.cdiClass}" (raw value ${d.cdiValue}/14), describing the dekad ${d.dekadStart} to ${d.dekadEnd}.`,
      `It is currently ${d.daysSinceDekadStart} days after that dekad began${d.daysSincePublished !== null ? `, and ${d.daysSincePublished} days since ICPAC actually published it` : " (publish date unknown)"}.${staleWarning}`,
      "The CDI is a purpose-built agricultural drought indicator (combines rainfall, soil moisture, and vegetation anomalies) — when it is reasonably current, weight it heavily for the DROUGHT assessment specifically, more authoritative than short-range rainfall alone for detecting an already-developing drought. Your drought reasoning MUST explicitly state whether and how this reading informed your assessment (including if you judged it too stale to weight heavily), and drought dataSources MUST include \"icpac-cdi\".",
    );
  } else {
    system.push(
      "",
      "No ICPAC Combined Drought Indicator reading is available for this woreda right now — do not cite \"icpac-cdi\" in drought dataSources.",
    );
  }

  if (input.rainfallObserved) {
    const r = input.rainfallObserved;
    const anomalyText =
      r.rainfallAnomalyPct !== null
        ? `${r.rainfallAnomalyPct.toFixed(0)}% relative to the 1991-2020 monthly normal (CHPclim2), pro-rated to this pentad's length`
        : "no anomaly available yet (climatology not yet computed for this woreda/month)";
    system.push(
      "",
      "DROUGHT-SPECIFIC ADDITIONAL INPUT — CHIRPS observed rainfall (satellite+station, not a forecast):",
      `${r.rainfallMm.toFixed(1)}mm actually fell over ${r.periodStart} to ${r.periodEnd} (a 5-day CHIRPS pentad), an anomaly of ${anomalyText}.`,
      "This is an OBSERVATION of the recent past, not a forecast — distinct from the Open-Meteo 14-day outlook above. When present, weight it for the DROUGHT assessment specifically as evidence of already-occurring rainfall deficit or surplus. Your drought reasoning MUST explicitly state whether and how this reading informed your assessment, and drought dataSources MUST include \"chirps-rainfall\".",
    );
  } else {
    system.push(
      "",
      "No CHIRPS observed-rainfall reading is available for this woreda right now — do not cite \"chirps-rainfall\" in drought dataSources.",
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
      `Vegetation over ${n.periodStart} to ${n.periodEnd} is at ${ndviPctOfMean.toFixed(0)}% of its 2012-2021 normal for this time of year${n.ndviValue !== null ? ` (raw NDVI ${n.ndviValue.toFixed(2)})` : ""}.${revisionNote}`,
      "Vegetation condition integrates weeks of prior moisture and grazing pressure — it does NOT always move in lockstep with the most recent rainfall reading, and that is informative, not noise. If vegetation condition AGREES with what rainfall/CDI already indicate, say so and let it strengthen your confidence. If it DISAGREES (e.g. rainfall looks normal but vegetation is depressed, suggesting a longer dry spell than recent rain alone would show; or vegetation looks fine despite a recent rainfall deficit, suggesting stored soil moisture is still buffering conditions), you MUST address that discrepancy explicitly in your drought reasoning — explain which signal you weighted more heavily and why, rather than defaulting to whichever input you read first or silently dropping the disagreement. Your drought reasoning MUST explicitly state whether and how this reading informed your assessment, and drought dataSources MUST include \"ndvi-eviirs\".",
    );
  } else {
    system.push(
      "",
      "No FEWS NET NDVI reading is available for this woreda right now — do not cite \"ndvi-eviirs\" in drought dataSources.",
    );
  }

  const user = [
    `Woreda: ${input.regionName} (region_id ${input.regionId})`,
    `14-day forecast summary: ${JSON.stringify(input.forecastSummary)}`,
    input.droughtIndicator
      ? `ICPAC Combined Drought Indicator: ${JSON.stringify(input.droughtIndicator)}`
      : "No ICPAC Combined Drought Indicator reading available.",
    input.rainfallObserved
      ? `CHIRPS observed rainfall: ${JSON.stringify(input.rainfallObserved)}`
      : "No CHIRPS observed-rainfall reading available.",
    input.ndviObserved && input.ndviObserved.pctOfMean !== null
      ? `FEWS NET NDVI vegetation condition: ${JSON.stringify(input.ndviObserved)}`
      : "No FEWS NET NDVI reading available.",
    input.riverContext
      ? `River context (HydroRIVERS, static): ${JSON.stringify(input.riverContext)}`
      : "No river context available for this woreda.",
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

/** AI Stage 1 — interpret. See docs/impact-rules-v1.md Part A. */
export async function interpretHazard(
  input: InterpretInput,
): Promise<InterpretResult> {
  const client = createAIClient();
  const { system, user } = buildPrompt(input);
  const prompt = `${system}\n\n${user}`;
  const failedAttempts: unknown[] = [];

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let parsed: DualHazardAssessment | null = null;
    let rawResponse: string;

    try {
      const response = await client.chat.completions.parse({
        model: AI_MODEL,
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
    }

    // Schema validity alone isn't enough: the model could return a
    // structurally valid row that still claims confidence/sources it has no
    // basis for. Enforced here, not just prompted, the same way
    // anticipate.ts checks citation grounding rather than trusting the
    // prompt alone.
    const floodConfidenceHonest = parsed === null || parsed.flood.confidence === "low";
    const floodDataSourcesHonest =
      parsed === null || (parsed.flood.dataSources.length === 1 && parsed.flood.dataSources[0] === "open-meteo");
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
    const ok =
      parsed !== null &&
      floodConfidenceHonest &&
      floodDataSourcesHonest &&
      droughtCdiCitationHonest &&
      droughtChirpsCitationHonest &&
      droughtNdviCitationHonest;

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
    });

    if (ok && parsed) {
      return { status: "ok", assessments: toAssessments(parsed) };
    }

    const reason = !parsed
      ? "parse failed"
      : !floodConfidenceHonest
        ? "flood confidence not low"
        : !floodDataSourcesHonest
          ? "flood cited a data source other than open-meteo"
          : !droughtCdiCitationHonest
            ? "drought dataSources didn't match whether a CDI reading was actually provided"
            : !droughtChirpsCitationHonest
              ? "drought dataSources didn't match whether a CHIRPS rainfall reading was actually provided"
              : "drought dataSources didn't match whether an NDVI reading was actually provided";
    failedAttempts.push({ attempt, rawResponse, reason });
  }

  await logAICall({
    stage: "interpret",
    regionId: input.regionId,
    model: AI_MODEL,
    prompt,
    rawResponse: null,
    validationResult: "escalated",
  });

  const reviewQueueId = await enqueueReview({
    stage: "interpret",
    regionId: input.regionId,
    reason: "AI Stage 1 output failed schema validation after retry",
    payload: { input, failedAttempts },
  });

  return { status: "escalated", reviewQueueId };
}

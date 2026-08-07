import "server-only";
import { zodResponseFormat } from "openai/helpers/zod";
import { createAIClient, AI_MODEL } from "./client";
import { dualHazardAssessmentSchema, type DualHazardAssessment, type HazardAssessment } from "./schemas";
import { logAICall } from "./log";
import { enqueueReview } from "./reviewQueue";
import type { ForecastSummary } from "../data-sources/openMeteo";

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

export type InterpretInput = {
  regionId: string;
  regionName: string;
  forecastSummary: ForecastSummary;
  /** Free-text bulletin entered in the admin panel (ICPAC/FEWS NET/DPPB). Not yet wired — M4. */
  manualBulletinText?: string;
  droughtIndicator?: DroughtIndicatorInput;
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
    "- dataSources must list every input that actually informed that hazard's assessment: \"open-meteo\" always (both hazards get it), and \"icpac-cdi\" ONLY for drought, and ONLY when a Combined Drought Indicator reading is provided below AND you actually used it. Never list a source you weren't given.",
    "",
    "FLOOD-SPECIFIC CONSTRAINT — read carefully, this is a hard limit on what the flood assessment can honestly claim:",
    "This system has NO real flood-specific data source. You only have Open-Meteo local point rainfall (total precipitation, max daily precipitation, days over the heavy-rain threshold, and the longest run of consecutive wet days). You do NOT have upstream river discharge, catchment, or hydrological routing data — real riverine flooding on rivers such as the Shabelle or Fafan depends on upstream conditions this system cannot observe.",
    "- confidence for flood MUST always be 'low'. Never report medium or high confidence for flood, no matter how strong the local rainfall signal looks — local rainfall alone cannot confirm riverine flood risk.",
    "- flood reasoning MUST say explicitly that the assessment is based on local rainfall forecast only, naming the specific figures used (total precipitation, days with heavy rain, and/or consecutive wet days), and MUST state that it does not reflect upstream or riverine conditions.",
    "- flood level may still be low/watch/warning/emergency based on how strong the LOCAL rain signal is (intense local rain can cause flash flooding independent of river systems) — but confidence stays low regardless, since local rain alone cannot confirm actual flooding.",
    "- flood dataSources must be exactly [\"open-meteo\"] — the CDI is an agricultural drought indicator and is never relevant to flood.",
  ];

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
      "No ICPAC Combined Drought Indicator reading is available for this woreda right now — assess drought from the Open-Meteo forecast summary alone, and drought dataSources must be exactly [\"open-meteo\"].",
    );
  }

  const user = [
    `Woreda: ${input.regionName} (region_id ${input.regionId})`,
    `14-day forecast summary: ${JSON.stringify(input.forecastSummary)}`,
    input.droughtIndicator
      ? `ICPAC Combined Drought Indicator: ${JSON.stringify(input.droughtIndicator)}`
      : "No ICPAC Combined Drought Indicator reading available.",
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
    const ok = parsed !== null && floodConfidenceHonest && floodDataSourcesHonest && droughtCdiCitationHonest;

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
          : "drought dataSources didn't match whether a CDI reading was actually provided";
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

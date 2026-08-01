import "server-only";
import { zodResponseFormat } from "openai/helpers/zod";
import { createAIClient, AI_MODEL } from "./client";
import { dualHazardAssessmentSchema, type DualHazardAssessment, type HazardAssessment } from "./schemas";
import { logAICall } from "./log";
import { enqueueReview } from "./reviewQueue";
import type { ForecastSummary } from "../data-sources/openMeteo";

const MAX_ATTEMPTS = 2;

export type InterpretInput = {
  regionId: string;
  regionName: string;
  forecastSummary: ForecastSummary;
  /** Free-text bulletin entered in the admin panel (ICPAC/FEWS NET/DPPB). Not yet wired — M4. */
  manualBulletinText?: string;
};

export type DualHazardResult = {
  drought: HazardAssessment;
  flood: HazardAssessment;
};

export type InterpretResult =
  | { status: "ok"; assessments: DualHazardResult }
  | { status: "escalated"; reviewQueueId: string };

function buildPrompt(input: InterpretInput): { system: string; user: string } {
  const system = [
    "You are the hazard-interpretation stage (Stage 1) of Degdeg, a climate-health early warning system for the Somali Region of Ethiopia.",
    "Read the 14-day forecast data for one woreda and produce TWO independent structured hazard assessments: one for drought, one for flood. Every woreda gets both, every run — never skip either one just because the signal for it is weak.",
    "",
    "General rules:",
    "- level (low/watch/warning/emergency) for EACH hazard must reflect the severity implied by the data, not a guess. 'low' is a valid, honest answer when the data doesn't support anything higher — it is not the same as skipping the hazard.",
    "- confidence must be 'low' whenever the forecast signal is weak, ambiguous, short-range only, or conflicts with the manual bulletin.",
    "- reasoning must cite the concrete numbers from the forecast summary you were given, separately for each hazard. Never invent figures.",
    "",
    "FLOOD-SPECIFIC CONSTRAINT — read carefully, this is a hard limit on what the flood assessment can honestly claim:",
    "This system has NO real flood-specific data source. You only have Open-Meteo local point rainfall (total precipitation, max daily precipitation, days over the heavy-rain threshold, and the longest run of consecutive wet days). You do NOT have upstream river discharge, catchment, or hydrological routing data — real riverine flooding on rivers such as the Shabelle or Fafan depends on upstream conditions this system cannot observe.",
    "- confidence for flood MUST always be 'low'. Never report medium or high confidence for flood, no matter how strong the local rainfall signal looks — local rainfall alone cannot confirm riverine flood risk.",
    "- flood reasoning MUST say explicitly that the assessment is based on local rainfall forecast only, naming the specific figures used (total precipitation, days with heavy rain, and/or consecutive wet days), and MUST state that it does not reflect upstream or riverine conditions.",
    "- flood level may still be low/watch/warning/emergency based on how strong the LOCAL rain signal is (intense local rain can cause flash flooding independent of river systems) — but confidence stays low regardless, since local rain alone cannot confirm actual flooding.",
  ].join("\n");

  const user = [
    `Woreda: ${input.regionName} (region_id ${input.regionId})`,
    `14-day forecast summary: ${JSON.stringify(input.forecastSummary)}`,
    input.manualBulletinText
      ? `Manual bulletin from admin panel: ${input.manualBulletinText}`
      : "No manual bulletin on file for this woreda.",
    "Produce one assessment for drought and one for flood, both grounded in the forecast summary above.",
  ].join("\n");

  return { system, user };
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

    // Schema validity alone isn't enough for flood: the model could return
    // a structurally valid row that still claims confidence it has no basis
    // for. Enforced here, not just prompted, the same way anticipate.ts
    // checks citation grounding rather than trusting the prompt alone.
    const floodConfidenceHonest = parsed === null || parsed.flood.confidence === "low";
    const ok = parsed !== null && floodConfidenceHonest;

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

    failedAttempts.push({ attempt, rawResponse, reason: parsed && !floodConfidenceHonest ? "flood confidence not low" : "parse failed" });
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

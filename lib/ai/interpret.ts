import "server-only";
import { zodResponseFormat } from "openai/helpers/zod";
import { createAIClient, AI_MODEL } from "./client";
import { hazardAssessmentSchema, type HazardAssessment } from "./schemas";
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

export type InterpretResult =
  | { status: "ok"; assessment: HazardAssessment }
  | { status: "escalated"; reviewQueueId: string };

function buildPrompt(input: InterpretInput): { system: string; user: string } {
  const system = [
    "You are the hazard-interpretation stage (Stage 1) of Degdeg, a climate-health early warning system for the Somali Region of Ethiopia.",
    "Read the 14-day forecast data for one woreda and produce a single structured hazard assessment.",
    "",
    "Rules:",
    "- hazard must be whichever of drought or flood the data actually signals — never report a hazard the data does not support.",
    "- level (low/watch/warning/emergency) must reflect the severity implied by the data, not a guess.",
    "- confidence must be 'low' whenever the forecast signal is weak, ambiguous, short-range only, or conflicts with the manual bulletin.",
    "- reasoning must cite the concrete numbers from the forecast summary you were given. Never invent figures.",
  ].join("\n");

  const user = [
    `Woreda: ${input.regionName} (region_id ${input.regionId})`,
    `14-day forecast summary: ${JSON.stringify(input.forecastSummary)}`,
    input.manualBulletinText
      ? `Manual bulletin from admin panel: ${input.manualBulletinText}`
      : "No manual bulletin on file for this woreda.",
  ].join("\n");

  return { system, user };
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
    let parsed: HazardAssessment | null = null;
    let rawResponse: string;

    try {
      const response = await client.chat.completions.parse({
        model: AI_MODEL,
        max_completion_tokens: 2048,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: zodResponseFormat(hazardAssessmentSchema, "hazard_assessment"),
      });
      parsed = response.choices[0]?.message?.parsed ?? null;
      rawResponse = JSON.stringify(response);
    } catch (err) {
      rawResponse = JSON.stringify({ error: err instanceof Error ? err.message : String(err) });
    }

    const ok = parsed !== null;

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

    if (ok) {
      return { status: "ok", assessment: parsed as HazardAssessment };
    }

    failedAttempts.push({ attempt, rawResponse });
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

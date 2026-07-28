import "server-only";
import { zodResponseFormat } from "openai/helpers/zod";
import { createAIClient, AI_MODEL } from "./client";
import {
  healthRiskBatchSchema,
  type HazardAssessment,
  type HealthRiskCandidate,
} from "./schemas";
import { partitionHealthRisks, type ImpactRuleRow } from "./validators";
import { logAICall } from "./log";
import { enqueueReview } from "./reviewQueue";

const MAX_ATTEMPTS = 2;

export type AnticipateInput = {
  regionId: string;
  regionName: string;
  hazardAssessment: HazardAssessment;
  /** impact_rules rows relevant to this hazard (hazard match or 'any'). */
  rules: ImpactRuleRow[];
};

export type AnticipateResult = {
  accepted: HealthRiskCandidate[];
  escalatedCount: number;
};

function buildPrompt(input: AnticipateInput): { system: string; user: string } {
  const system = [
    "You are the health-impact anticipation stage (Stage 2) of Degdeg.",
    "You receive a hazard assessment for one woreda and the relevant rows of the impact-rules table.",
    "",
    "Rules:",
    "- Every health risk you report MUST cite at least one rule code from the table in cited_rule_codes.",
    "- window_start_weeks/window_end_weeks MUST fall entirely within the lead_time_weeks range of at least one cited rule.",
    "- Never invent a rule code that is not in the table you were given.",
    "- Never report a disease/outcome that isn't the outcome of a rule you cite.",
    "- If no rule plausibly applies given the hazard assessment, return an empty array rather than fabricating a risk.",
  ].join("\n");

  const user = [
    `Woreda: ${input.regionName} (region_id ${input.regionId})`,
    `Hazard assessment: ${JSON.stringify(input.hazardAssessment)}`,
    `Impact rules table: ${JSON.stringify(input.rules)}`,
  ].join("\n");

  return { system, user };
}

/**
 * AI Stage 2 — anticipate. See docs/impact-rules-v1.md Part A.
 *
 * Retries the whole call once only when nothing usable comes back (parse
 * failure, or every row fails grounding). If the model returns a mix of
 * valid and invalid rows, the valid ones are accepted immediately and the
 * invalid ones escalated immediately — retrying the full batch at that
 * point would risk re-accepting the same valid rows twice.
 */
export async function anticipateHealthRisks(
  input: AnticipateInput,
): Promise<AnticipateResult> {
  const client = createAIClient();
  const { system, user } = buildPrompt(input);
  const prompt = `${system}\n\n${user}`;

  let lastInvalidCount = 0;
  let lastParsedOk = false;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let parsedOk = false;
    let rows: HealthRiskCandidate[] = [];
    let rawResponse: string;

    try {
      const response = await client.chat.completions.parse({
        model: AI_MODEL,
        max_completion_tokens: 4096,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: zodResponseFormat(healthRiskBatchSchema, "health_risk_batch"),
      });
      const parsed = response.choices[0]?.message?.parsed ?? null;
      parsedOk = parsed !== null;
      rows = parsed?.risks ?? [];
      rawResponse = JSON.stringify(response);
    } catch (err) {
      rawResponse = JSON.stringify({ error: err instanceof Error ? err.message : String(err) });
    }

    const { valid, invalid } = partitionHealthRisks(rows, input.rules);

    await logAICall({
      stage: "anticipate",
      regionId: input.regionId,
      model: AI_MODEL,
      prompt,
      rawResponse,
      validationResult: !parsedOk || (rows.length > 0 && valid.length === 0)
        ? attempt === 1
          ? "invalid"
          : "retry_invalid"
        : attempt === 1
          ? "valid"
          : "retry_valid",
    });

    // Legitimately no applicable risks, or a batch with at least one usable
    // row: accept what's valid, escalate what isn't, and stop.
    if (parsedOk && (rows.length === 0 || valid.length > 0)) {
      for (const failure of invalid) {
        await enqueueReview({
          stage: "anticipate",
          regionId: input.regionId,
          reason: `AI Stage 2 row failed grounding: ${failure.reason}`,
          payload: failure.risk,
        });
      }
      return { accepted: valid, escalatedCount: invalid.length };
    }

    // Parse failed, or every row failed grounding — worth a retry.
    lastInvalidCount = invalid.length;
    lastParsedOk = parsedOk;
  }

  await logAICall({
    stage: "anticipate",
    regionId: input.regionId,
    model: AI_MODEL,
    prompt,
    rawResponse: null,
    validationResult: "escalated",
  });

  await enqueueReview({
    stage: "anticipate",
    regionId: input.regionId,
    reason: lastParsedOk
      ? "AI Stage 2 returned only ungrounded rows after retry"
      : "AI Stage 2 output failed schema validation after retry",
    payload: { input, invalidCount: lastInvalidCount },
  });

  return { accepted: [], escalatedCount: Math.max(lastInvalidCount, 1) };
}

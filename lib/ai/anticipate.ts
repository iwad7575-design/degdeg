import "server-only";
import { zodResponseFormat } from "openai/helpers/zod";
import { createAIClient, AI_MODEL, ASSESSMENT_TEMPERATURE } from "./client";
import {
  healthRiskBatchSchema,
  type HazardAssessment,
  type HealthRiskCandidate,
} from "./schemas";
import { parseIntRange, partitionHealthRisks, type ImpactRuleRow } from "./validators";
import { checkRuleConditions, failedConditions, type ConditionStatuses } from "./ruleTriggers";
import { sustainedDrought, type CdiDekad, type SustainedDrought } from "./sustainedDrought";
import { describeAIError, invalidOutput, NO_USABLE_ANSWER } from "./callError";
import { logAICall } from "./log";
import { enqueueReview } from "./reviewQueue";

const MAX_ATTEMPTS = 2;

export type AnticipateInput = {
  regionId: string;
  regionName: string;
  hazardAssessment: HazardAssessment;
  /** The impact_rules table. Rules that don't apply to this assessment are never shown to the AI. */
  rules: ImpactRuleRow[];
  /** Stored drought indicator readings, for rules that need a sustained drought. Empty when there are none. */
  cdiDekads: CdiDekad[];
};

/** `rule_conditions`: per cited rule, which conditions code found met and which are only assumed. */
export type AcceptedHealthRisk = HealthRiskCandidate & { rule_conditions: Record<string, ConditionStatuses> };

export type AnticipateResult = {
  accepted: AcceptedHealthRisk[];
  escalatedCount: number;
};

/** The stored form "[1,5)" means weeks 1 to 4, but the model read it as 1 to 5 and its rows were then rejected. */
function weeksText(leadTimeWeeks: string): string {
  const { min, max } = parseIntRange(leadTimeWeeks);
  return `${min} to ${max}, both included`;
}

function buildPrompt(
  input: AnticipateInput,
  applicableRules: ImpactRuleRow[],
  conditionsByCode: Map<string, ConditionStatuses>,
  drought: SustainedDrought,
): { system: string; user: string } {
  const system = [
    "You are the health-impact anticipation stage (Stage 2) of Degdeg.",
    "You receive a hazard assessment for one woreda and the relevant rows of the impact-rules table.",
    "",
    "Rules:",
    "- Every health risk you report MUST cite at least one rule code from the table in cited_rule_codes.",
    "- window_start_weeks/window_end_weeks MUST fall entirely within the lead_time_weeks range of at least one cited rule.",
    "- Never invent a rule code that is not in the table you were given.",
    "- cited_rule_codes must contain ONLY rules whose own `outcome` field is the SAME condition as the `disease` you are reporting for that row. Map outcome -> rule one at a time: pick the disease/outcome first, then cite the specific rule(s) that describe that exact outcome. Never cite a rule whose outcome is a different disease just because it's also triggered by the same hazard -- e.g. if you are reporting a measles risk, cite only the rule about measles, never a scabies/trachoma or AWD rule just because it's also a drought rule.",
    "- Do not bulk-cite multiple loosely related rules on one row 'to be safe'. Every rule code you cite is a claim that THAT SPECIFIC rule's outcome matches THIS SPECIFIC row's disease -- an unrelated citation is a fabrication, not extra grounding.",
    "- If two rules genuinely share the same outcome (e.g. two malnutrition rules with different lead times), you may cite both -- but only when their outcomes actually match, not as a hedge.",
    "- The table holds only rules whose hazard, minimum level and drought duration were already checked and are met. A condition marked \"assumed\" was NOT checked: there is no data on it. If you cite such a rule, say in the rationale that the condition is assumed. Never write that it is happening.",
    "- If you mention the drought indicator (CDI), state its age in days exactly as given.",
    "- If no rule plausibly applies given the hazard assessment, return an empty array rather than fabricating a risk.",
  ].join("\n");

  const user = [
    `Woreda: ${input.regionName} (region_id ${input.regionId})`,
    `Hazard assessment: ${JSON.stringify(input.hazardAssessment)}`,
    ...(input.hazardAssessment.hazard === "drought" ? [`Drought duration, checked by code: ${drought.text}`] : []),
    `Impact rules table: ${JSON.stringify(
      applicableRules.map(({ condition: _condition, ...rule }) => ({
        ...rule,
        lead_time_weeks: weeksText(rule.lead_time_weeks),
        conditions: conditionsByCode.get(rule.code),
      })),
    )}`,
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
  const drought = sustainedDrought(input.cdiDekads);
  const facts = {
    hazard: input.hazardAssessment.hazard,
    level: input.hazardAssessment.level,
    sustainedDrought: drought,
  };
  const conditionsByCode = new Map(input.rules.map((rule) => [rule.code, checkRuleConditions(rule, facts)]));
  const applicableRules = input.rules.filter((rule) => failedConditions(conditionsByCode.get(rule.code)!).length === 0);
  // Most days most woredas are at low or watch, where no rule applies. There is
  // nothing to ask the AI about then: any risk it returned would be rejected.
  if (applicableRules.length === 0) return { accepted: [], escalatedCount: 0 };

  const client = createAIClient();
  const { system, user } = buildPrompt(input, applicableRules, conditionsByCode, drought);
  const prompt = `${system}\n\n${user}`;

  let lastInvalidCount = 0;
  let lastParsedOk = false;
  let lastFailure: string | undefined;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let parsedOk = false;
    let rows: HealthRiskCandidate[] = [];
    let rawResponse: string;
    let callError: string | null = null;

    try {
      const response = await client.chat.completions.parse({
        model: AI_MODEL,
        temperature: ASSESSMENT_TEMPERATURE,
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
      callError = describeAIError(err);
    }

    const { valid, invalid } = partitionHealthRisks(rows, input.rules, conditionsByCode);

    const failure = !parsedOk
      ? (callError ?? NO_USABLE_ANSWER)
      : invalid.length > 0
        ? invalidOutput(`${invalid.length} of ${rows.length} rows rejected: ${[...new Set(invalid.map((f) => f.reason))].join("; ")}`)
        : undefined;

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
      error: failure,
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
      return {
        accepted: valid.map((risk) => ({
          ...risk,
          rule_conditions: Object.fromEntries(risk.cited_rule_codes.map((code) => [code, conditionsByCode.get(code)!])),
        })),
        escalatedCount: invalid.length,
      };
    }

    // Parse failed, or every row failed grounding — worth a retry.
    lastInvalidCount = invalid.length;
    lastParsedOk = parsedOk;
    lastFailure = failure;
  }

  await logAICall({
    stage: "anticipate",
    regionId: input.regionId,
    model: AI_MODEL,
    prompt,
    rawResponse: null,
    validationResult: "escalated",
    error: lastFailure,
  });

  await enqueueReview({
    stage: "anticipate",
    regionId: input.regionId,
    reason: lastParsedOk
      ? "AI Stage 2 returned only ungrounded rows after retry"
      : `AI Stage 2 failed twice. ${lastFailure}`,
    payload: { input, invalidCount: lastInvalidCount },
  });

  return { accepted: [], escalatedCount: Math.max(lastInvalidCount, 1) };
}

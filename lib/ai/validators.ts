import type { HealthRiskCandidate } from "./schemas";

/** Shape of an impact_rules row as returned by supabase-js. */
export type ImpactRuleRow = {
  code: string;
  hazard: string;
  /** Postgres int4range, serialized as text (e.g. "[1,5)") by PostgREST. */
  lead_time_weeks: string;
};

export type ValidationFailure = { risk: HealthRiskCandidate; reason: string };

/**
 * Parses a Postgres int4range's text representation into an inclusive
 * {min, max} pair. Postgres always canonicalizes discrete ranges to `[)`
 * on storage regardless of how they were constructed, so this normalizes
 * whichever bound characters come back.
 */
export function parseIntRange(raw: string): { min: number; max: number } {
  const match = raw.match(/^([[(])(-?\d+)?,(-?\d+)?([\])])$/);
  if (!match) {
    throw new Error(`Unrecognized int4range format: "${raw}"`);
  }
  const [, openBracket, lowerStr, upperStr, closeBracket] = match;

  let min = lowerStr !== undefined ? parseInt(lowerStr, 10) : -Infinity;
  let max = upperStr !== undefined ? parseInt(upperStr, 10) : Infinity;

  if (openBracket === "(") min += 1;
  if (closeBracket === ")") max -= 1;

  return { min, max };
}

/**
 * Rule 1 (grounding, not freestyling): a health-risk candidate is only
 * accepted if it cites at least one real impact_rules.code, and its
 * lead-time window falls entirely inside that cited rule's range.
 */
export function validateHealthRisk(
  risk: HealthRiskCandidate,
  rulesByCode: Map<string, ImpactRuleRow>,
): { valid: true } | { valid: false; reason: string } {
  if (risk.cited_rule_codes.length === 0) {
    return { valid: false, reason: "no rule citation" };
  }

  for (const code of risk.cited_rule_codes) {
    if (!rulesByCode.has(code)) {
      return { valid: false, reason: `cited rule "${code}" does not exist` };
    }
  }

  const withinAnyCitedRule = risk.cited_rule_codes.some((code) => {
    const rule = rulesByCode.get(code)!;
    const { min, max } = parseIntRange(rule.lead_time_weeks);
    return risk.window_start_weeks >= min && risk.window_end_weeks <= max;
  });

  if (!withinAnyCitedRule) {
    return {
      valid: false,
      reason: "lead-time window falls outside every cited rule's range",
    };
  }

  return { valid: true };
}

export function partitionHealthRisks(
  risks: HealthRiskCandidate[],
  rules: ImpactRuleRow[],
): { valid: HealthRiskCandidate[]; invalid: ValidationFailure[] } {
  const rulesByCode = new Map(rules.map((rule) => [rule.code, rule]));
  const valid: HealthRiskCandidate[] = [];
  const invalid: ValidationFailure[] = [];

  for (const risk of risks) {
    const result = validateHealthRisk(risk, rulesByCode);
    if (result.valid) {
      valid.push(risk);
    } else {
      invalid.push({ risk, reason: result.reason });
    }
  }

  return { valid, invalid };
}

import type { HealthRiskCandidate } from "./schemas";
import { failedConditions, type ConditionStatuses } from "./ruleTriggers";

/** Shape of an impact_rules row as returned by supabase-js. */
export type ImpactRuleRow = {
  code: string;
  hazard: string;
  /** The rule's outcome/disease description (e.g. "AWD / cholera outbreak risk") -- must be included in the prompt so the model can actually map outcome -> rule, not guess from the bare code. */
  disease: string;
  /** Postgres int4range, serialized as text (e.g. "[1,5)") by PostgREST. */
  lead_time_weeks: string;
  /** What has to be true before the rule applies: always min_level, sometimes more. See ruleTriggers.ts for what code can check. */
  condition: { min_level?: string; sustained_dekads?: number; [other: string]: unknown };
};

export type ValidationFailure = { risk: HealthRiskCandidate; reason: string };

/**
 * Normalizes each impact_rules.code to the outcome category its rule
 * actually describes (docs/impact-rules-v1.md Part C). Citing a real rule
 * with a window inside its lead-time range isn't enough grounding on its
 * own -- a row can still cite a rule whose outcome has nothing to do with
 * the disease it's claiming (e.g. DR-05 "scabies, trachoma" cited for a
 * measles risk). Keep this in sync if the impact rules table changes.
 */
export const RULE_OUTCOME_CATEGORY: Record<string, string> = {
  "FL-01": "awd_cholera",
  "FL-02": "malaria",
  "FL-03": "measles",
  "FL-04": "enteric_hepE",
  "FL-05": "wound_lepto",
  "FL-06": "service_disruption",
  "DR-01": "malnutrition",
  "DR-02": "awd_cholera",
  "DR-03": "measles",
  "DR-04": "malnutrition",
  "DR-05": "scabies_trachoma",
  "DR-06": "excess_mortality",
  "DR-07": "heat_illness",
  "XC-01": "communicable_displacement",
  "XC-02": "mhpss",
};

const CATEGORY_KEYWORDS: [string, RegExp][] = [
  ["awd_cholera", /cholera|\bawd\b|acute watery diarrh?o?ea|watery diarrh?o?ea/i],
  ["malaria", /malaria/i],
  ["measles", /measles/i],
  ["enteric_hepE", /enteric fever|hepatitis|typhoid/i],
  ["wound_lepto", /wound|leptospirosis|snakebite|skin disease/i],
  // Before service_disruption: rule XC-02 also mentions chronic care.
  ["mhpss", /mental health|psychosocial|\bmhpss\b/i],
  ["service_disruption", /health service disruption|interrupted.*(care|service)|chronic care/i],
  // Before malnutrition: rule DR-06 also mentions it.
  ["excess_mortality", /excess.*mortality|mortality.*spiral/i],
  ["malnutrition", /malnutrition|wasting|\bsam\b|\bmam\b|\bgam\b|milk[- ]deficit/i],
  ["scabies_trachoma", /scabies|trachoma|hygiene-related/i],
  ["heat_illness", /heat illness|heat stress|dehydration/i],
  ["communicable_displacement", /communicable disease amplification|displacement.*disease/i],
];

/** The first match wins, so the order matters. Classifies free-text disease/outcome wording into a RULE_OUTCOME_CATEGORY key, or null if unrecognized. */
export function classifyOutcome(text: string): string | null {
  for (const [category, pattern] of CATEGORY_KEYWORDS) {
    if (pattern.test(text)) return category;
  }
  return null;
}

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
 * accepted if it cites at least one real impact_rules.code, every rule it
 * cites applies to this assessment, and its lead-time window falls entirely
 * inside that cited rule's range.
 */
export function validateHealthRisk(
  risk: HealthRiskCandidate,
  rulesByCode: Map<string, ImpactRuleRow>,
  conditionsByCode: Map<string, ConditionStatuses>,
): { valid: true } | { valid: false; reason: string } {
  if (risk.cited_rule_codes.length === 0) {
    return { valid: false, reason: "no rule citation" };
  }

  for (const code of risk.cited_rule_codes) {
    if (!rulesByCode.has(code)) {
      return { valid: false, reason: `cited rule "${code}" does not exist` };
    }
  }

  for (const code of risk.cited_rule_codes) {
    const failed = failedConditions(conditionsByCode.get(code) ?? { conditions: "unknown" });
    if (failed.length > 0) {
      return { valid: false, reason: `cited rule "${code}" does not apply: ${failed.join(", ")}` };
    }
  }

  const claimedCategory = classifyOutcome(risk.disease);
  if (!claimedCategory) {
    return {
      valid: false,
      reason: `disease "${risk.disease}" does not match a recognized outcome category`,
    };
  }

  const mismatchedCodes = risk.cited_rule_codes.filter(
    (code) => RULE_OUTCOME_CATEGORY[code] !== claimedCategory,
  );
  if (mismatchedCodes.length > 0) {
    return {
      valid: false,
      reason: `cited rule(s) [${mismatchedCodes.join(", ")}] outcome does not match claimed disease "${risk.disease}" (expected category "${claimedCategory}")`,
    };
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
  conditionsByCode: Map<string, ConditionStatuses>,
): { valid: HealthRiskCandidate[]; invalid: ValidationFailure[] } {
  const rulesByCode = new Map(rules.map((rule) => [rule.code, rule]));
  const valid: HealthRiskCandidate[] = [];
  const invalid: ValidationFailure[] = [];

  for (const risk of risks) {
    const result = validateHealthRisk(risk, rulesByCode, conditionsByCode);
    if (result.valid) {
      valid.push(risk);
    } else {
      invalid.push({ risk, reason: result.reason });
    }
  }

  return { valid, invalid };
}

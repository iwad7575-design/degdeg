import { LEVEL_SEVERITY, type HazardLevel } from "../hazard-levels";
import type { SustainedDrought } from "./sustainedDrought";
import type { ImpactRuleRow } from "./validators";

/**
 * met / not_met / unknown: decided by code from stored data. Unknown never
 * counts as met. assumed: the rule asks for something Degdeg has no data on
 * (displacement, migration, livestock stress, a facility in the flooded area,
 * inundation, a heatwave), so nobody has checked it.
 */
export type ConditionStatus = "met" | "not_met" | "unknown" | "assumed";
export type ConditionStatuses = Record<string, ConditionStatus>;

export type TriggerFacts = {
  hazard: string;
  level: HazardLevel;
  sustainedDrought: SustainedDrought;
};

function minLevelStatus(minLevel: unknown, level: HazardLevel): ConditionStatus {
  if (typeof minLevel !== "string" || !(minLevel in LEVEL_SEVERITY)) return "unknown";
  return LEVEL_SEVERITY[level] >= LEVEL_SEVERITY[minLevel as HazardLevel] ? "met" : "not_met";
}

function sustainedStatus(needed: unknown, fact: SustainedDrought): ConditionStatus {
  if (typeof needed !== "number") return "unknown";
  if (fact.dekadsInARow >= needed) return "met";
  return fact.endedBy === "lower_level" ? "not_met" : "unknown";
}

/** Every condition of one rule, for one assessment. Stored with each health risk as `rule_conditions`. */
export function checkRuleConditions(rule: ImpactRuleRow, facts: TriggerFacts): ConditionStatuses {
  const { min_level, sustained_dekads, ...others } = rule.condition;
  return {
    hazard: rule.hazard === "any" || rule.hazard === facts.hazard ? "met" : "not_met",
    min_level: minLevelStatus(min_level, facts.level),
    ...(sustained_dekads !== undefined
      ? { sustained_dekads: sustainedStatus(sustained_dekads, facts.sustainedDrought) }
      : {}),
    ...Object.fromEntries(Object.keys(others).map((name) => [name, "assumed" as const])),
  };
}

/** Conditions that stop a rule from being cited. */
export function failedConditions(statuses: ConditionStatuses): string[] {
  return Object.entries(statuses)
    .filter(([, status]) => status === "not_met" || status === "unknown")
    .map(([name, status]) => `${name} ${status === "unknown" ? "unknown" : "not met"}`);
}

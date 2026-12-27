import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkRuleConditions, failedConditions, type TriggerFacts } from "./ruleTriggers";
import type { ImpactRuleRow } from "./validators";

/** The 15 rules as documented, which is what seeded impact_rules. */
const doc = readFileSync("docs/impact-rules-v1.md", "utf8");
const seed = JSON.parse(doc.slice(doc.indexOf("```json") + 7, doc.indexOf("```", doc.indexOf("```json") + 7))) as {
  id: string;
  hazard: string;
  outcome: string;
  condition: ImpactRuleRow["condition"];
}[];
const rules: ImpactRuleRow[] = seed.map((r) => ({
  code: r.id,
  hazard: r.hazard,
  disease: r.outcome,
  lead_time_weeks: "[0,53)",
  condition: r.condition,
}));

const facts = (over: Partial<TriggerFacts>): TriggerFacts => ({
  hazard: "drought",
  level: "warning",
  sustainedDrought: { dekadsInARow: 2, endedBy: "lower_level", text: "" },
  ...over,
});
const citable = (f: TriggerFacts) =>
  rules.filter((r) => failedConditions(checkRuleConditions(r, f)).length === 0).map((r) => r.code);
const rule = (code: string) => rules.find((r) => r.code === code)!;

describe("checkRuleConditions over all 15 rules", () => {
  it("has all 15 rules", () => expect(rules).toHaveLength(15));

  it.each([
    ["drought", "low", []],
    ["drought", "watch", []],
    ["drought", "warning", ["DR-01", "DR-02", "DR-03", "DR-04", "DR-05", "DR-07", "XC-01", "XC-02"]],
    ["drought", "emergency", ["DR-01", "DR-02", "DR-03", "DR-04", "DR-05", "DR-06", "DR-07", "XC-01", "XC-02"]],
    ["flood", "low", []],
    ["flood", "watch", ["FL-05"]],
    ["flood", "warning", ["FL-01", "FL-02", "FL-03", "FL-04", "FL-05", "FL-06", "XC-01", "XC-02"]],
    ["flood", "emergency", ["FL-01", "FL-02", "FL-03", "FL-04", "FL-05", "FL-06", "XC-01", "XC-02"]],
  ] as const)("%s at %s allows %j", (hazard, level, expected) => {
    expect(citable(facts({ hazard, level })).sort()).toEqual([...expected].sort());
  });

  it("records what code cannot check as assumed, never met", () => {
    const assumed = rules.flatMap((r) =>
      Object.entries(checkRuleConditions(r, facts({ hazard: r.hazard === "flood" ? "flood" : "drought" })))
        .filter(([, status]) => status === "assumed")
        .map(([name]) => `${r.code} ${name}`),
    );
    expect(assumed).toEqual([
      "FL-03 displacement",
      "FL-05 inundation",
      "FL-06 facility_in_catchment",
      "DR-03 migration",
      "DR-04 livestock_stress",
      "DR-07 heatwave",
      "XC-01 displacement",
    ]);
  });

  it("DR-01 is not citable when drought is not sustained, or when a dekad is missing", () => {
    const check = (dekadsInARow: number, endedBy: "lower_level" | "no_reading") =>
      checkRuleConditions(rule("DR-01"), facts({ sustainedDrought: { dekadsInARow, endedBy, text: "" } }));
    expect(check(1, "lower_level").sustained_dekads).toBe("not_met");
    expect(check(1, "no_reading").sustained_dekads).toBe("unknown");
    expect(failedConditions(check(1, "no_reading"))).toEqual(["sustained_dekads unknown"]);
    expect(check(3, "no_reading").sustained_dekads).toBe("met");
  });

  it("a rule with no usable minimum level cannot be cited", () => {
    const broken = { ...rule("DR-02"), condition: {} };
    expect(failedConditions(checkRuleConditions(broken, facts({})))).toEqual(["min_level unknown"]);
  });
});

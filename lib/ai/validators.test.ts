import { describe, expect, it } from "vitest";
import { parseIntRange, partitionHealthRisks, validateHealthRisk } from "./validators";
import type { HealthRiskCandidate } from "./schemas";
import type { ImpactRuleRow } from "./validators";

const FL01: ImpactRuleRow = {
  code: "FL-01",
  hazard: "flood",
  disease: "AWD / cholera outbreak risk",
  // Postgres canonicalizes int4range to `[)` on storage — [1,4] inclusive becomes [1,5).
  lead_time_weeks: "[1,5)",
};

const DR01: ImpactRuleRow = {
  code: "DR-01",
  hazard: "drought",
  disease: "SAM/MAM admissions surge",
  lead_time_weeks: "[4,13)",
};

const DR04: ImpactRuleRow = {
  code: "DR-04",
  hazard: "drought",
  disease: "Child malnutrition via milk-deficit pathway",
  lead_time_weeks: "[8,17)",
};

const DR05: ImpactRuleRow = {
  code: "DR-05",
  hazard: "drought",
  disease: "Scabies, trachoma, hygiene-related disease",
  lead_time_weeks: "[4,13)",
};

function risk(overrides: Partial<HealthRiskCandidate>): HealthRiskCandidate {
  return {
    disease: "AWD / cholera outbreak risk",
    risk_level: "warning",
    window_start_weeks: 1,
    window_end_weeks: 4,
    cited_rule_codes: ["FL-01"],
    rationale: "Flood contaminates shallow wells and berkads.",
    ...overrides,
  };
}

describe("parseIntRange", () => {
  it("parses a canonical [) range as inclusive min, inclusive max-1", () => {
    expect(parseIntRange("[1,5)")).toEqual({ min: 1, max: 4 });
  });

  it("parses an inclusive-inclusive [] range", () => {
    expect(parseIntRange("[1,4]")).toEqual({ min: 1, max: 4 });
  });

  it("parses an unbounded lower range", () => {
    expect(parseIntRange("(,4)")).toEqual({ min: -Infinity, max: 3 });
  });
});

describe("validateHealthRisk", () => {
  // FL-01 flood -> AWD: window [1,4] cites FL-01 whose range is [1,4] -> accepted.
  it("accepts a risk whose window falls inside its cited rule's range (FL-01 flood -> AWD)", () => {
    const result = validateHealthRisk(risk({}), new Map([["FL-01", FL01]]));
    expect(result).toEqual({ valid: true });
  });

  // Fabricated risk citing a rule id that doesn't exist in the table.
  it("rejects a risk that cites a rule id not in the table", () => {
    const result = validateHealthRisk(
      risk({ cited_rule_codes: ["ZZ-99"] }),
      new Map([["FL-01", FL01]]),
    );
    expect(result).toEqual({ valid: false, reason: 'cited rule "ZZ-99" does not exist' });
  });

  it("rejects a risk with no rule citation at all", () => {
    const result = validateHealthRisk(
      risk({ cited_rule_codes: [] }),
      new Map([["FL-01", FL01]]),
    );
    expect(result.valid).toBe(false);
  });

  // Lead time outside the cited rule's range (rule allows weeks 1-4, risk claims weeks 10-12).
  it("rejects a risk whose lead time falls outside its cited rule's range", () => {
    const result = validateHealthRisk(
      risk({ window_start_weeks: 10, window_end_weeks: 12, cited_rule_codes: ["FL-01"] }),
      new Map([["FL-01", FL01]]),
    );
    expect(result).toEqual({
      valid: false,
      reason: "lead-time window falls outside every cited rule's range",
    });
  });

  // DR-01 and DR-04 are both real malnutrition rules (same outcome category)
  // with different lead-time ranges -- [4,6] fits only DR-01's [4,12].
  it("accepts a risk if its window fits at least one of several same-category cited rules", () => {
    const result = validateHealthRisk(
      risk({
        disease: "SAM/MAM admissions surge",
        window_start_weeks: 4,
        window_end_weeks: 6,
        cited_rule_codes: ["DR-01", "DR-04"],
      }),
      new Map([
        ["DR-01", DR01],
        ["DR-04", DR04],
      ]),
    );
    expect(result).toEqual({ valid: true });
  });

  // Regression test for the citation-accuracy bug: DR-05's outcome is
  // scabies/trachoma, not measles -- citing it for a measles risk must be
  // rejected even though DR-05 is a real rule with a matching lead time.
  it("rejects a risk whose cited rule's outcome doesn't match the claimed disease", () => {
    const result = validateHealthRisk(
      risk({
        disease: "Measles outbreak risk",
        window_start_weeks: 5,
        window_end_weeks: 8,
        cited_rule_codes: ["DR-05"],
      }),
      new Map([["DR-05", DR05]]),
    );
    expect(result).toEqual({
      valid: false,
      reason:
        'cited rule(s) [DR-05] outcome does not match claimed disease "Measles outbreak risk" (expected category "measles")',
    });
  });

  // Regression test for the "cite everything drought-related in bulk" bug:
  // only DR-01 is actually a malnutrition rule -- DR-02 (AWD) and DR-05
  // (scabies/trachoma) don't belong on this citation list, so the whole row
  // is rejected even though DR-01 alone would have been valid.
  it("rejects a risk citing a mix of matching and non-matching rules (bulk-citing)", () => {
    const result = validateHealthRisk(
      risk({
        disease: "Acute malnutrition (GAM/SAM/MAM)",
        window_start_weeks: 5,
        window_end_weeks: 8,
        cited_rule_codes: ["DR-01", "DR-02", "DR-05"],
      }),
      new Map([
        ["DR-01", DR01],
        ["DR-02", { code: "DR-02", hazard: "drought", disease: "AWD from unsafe water", lead_time_weeks: "[2,9)" }],
        ["DR-05", DR05],
      ]),
    );
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.reason).toContain("DR-02");
      expect(result.reason).toContain("DR-05");
      expect(result.reason).not.toContain("DR-01,");
    }
  });

  it("rejects a risk whose disease text doesn't match any recognized outcome category", () => {
    const result = validateHealthRisk(
      risk({ disease: "General ill health", cited_rule_codes: ["FL-01"] }),
      new Map([["FL-01", FL01]]),
    );
    expect(result).toEqual({
      valid: false,
      reason: 'disease "General ill health" does not match a recognized outcome category',
    });
  });
});

describe("partitionHealthRisks", () => {
  it("splits a mixed batch into valid and invalid with reasons", () => {
    const rows: HealthRiskCandidate[] = [
      risk({}), // valid
      risk({ cited_rule_codes: ["ZZ-99"] }), // fabricated rule id
      risk({ window_start_weeks: 10, window_end_weeks: 12 }), // out of range
    ];

    const { valid, invalid } = partitionHealthRisks(rows, [FL01]);

    expect(valid).toHaveLength(1);
    expect(invalid).toHaveLength(2);
    expect(invalid.map((f) => f.reason)).toEqual([
      'cited rule "ZZ-99" does not exist',
      "lead-time window falls outside every cited rule's range",
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { parseIntRange, partitionHealthRisks, validateHealthRisk } from "./validators";
import type { HealthRiskCandidate } from "./schemas";
import type { ImpactRuleRow } from "./validators";

const FL01: ImpactRuleRow = {
  code: "FL-01",
  hazard: "flood",
  // Postgres canonicalizes int4range to `[)` on storage — [1,4] inclusive becomes [1,5).
  lead_time_weeks: "[1,5)",
};

const FL02: ImpactRuleRow = {
  code: "FL-02",
  hazard: "flood",
  lead_time_weeks: "[4,9)",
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

  it("accepts a risk if its window fits at least one of several cited rules", () => {
    const result = validateHealthRisk(
      risk({ window_start_weeks: 6, window_end_weeks: 8, cited_rule_codes: ["FL-01", "FL-02"] }),
      new Map([
        ["FL-01", FL01],
        ["FL-02", FL02],
      ]),
    );
    expect(result).toEqual({ valid: true });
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

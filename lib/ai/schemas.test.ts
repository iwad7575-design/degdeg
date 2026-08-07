import { describe, expect, it } from "vitest";
import { dualHazardAssessmentSchema, hazardAssessmentSchema, healthRiskSchema } from "./schemas";

describe("hazardAssessmentSchema", () => {
  it("accepts a well-formed assessment", () => {
    const result = hazardAssessmentSchema.safeParse({
      hazard: "flood",
      level: "warning",
      confidence: "high",
      reasoning: "14-day total precipitation of 180mm exceeds the warning threshold.",
      dataSources: ["open-meteo"],
    });
    expect(result.success).toBe(true);
  });

  it("rejects an unknown hazard value", () => {
    const result = hazardAssessmentSchema.safeParse({
      hazard: "earthquake",
      level: "warning",
      confidence: "high",
      reasoning: "x",
    });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown level value", () => {
    const result = hazardAssessmentSchema.safeParse({
      hazard: "flood",
      level: "severe",
      confidence: "high",
      reasoning: "x",
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty reasoning", () => {
    const result = hazardAssessmentSchema.safeParse({
      hazard: "flood",
      level: "warning",
      confidence: "high",
      reasoning: "",
    });
    expect(result.success).toBe(false);
  });
});

describe("dualHazardAssessmentSchema", () => {
  const drought = {
    level: "watch",
    confidence: "medium",
    reasoning: "Total 14-day precipitation of 12mm is well below the seasonal average.",
    dataSources: ["open-meteo"],
  };
  const flood = {
    level: "low",
    confidence: "low",
    reasoning:
      "Only local rainfall (Open-Meteo) is available -- no upstream discharge data for the Shabelle/Fafan basins, so this reflects local heavy-rain signal only, not confirmed riverine flood risk.",
    dataSources: ["open-meteo"],
  };

  it("accepts a well-formed dual assessment", () => {
    const result = dualHazardAssessmentSchema.safeParse({ drought, flood });
    expect(result.success).toBe(true);
  });

  it("rejects a payload missing the flood assessment", () => {
    const result = dualHazardAssessmentSchema.safeParse({ drought });
    expect(result.success).toBe(false);
  });

  it("rejects a payload missing the drought assessment", () => {
    const result = dualHazardAssessmentSchema.safeParse({ flood });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown level value in either hazard", () => {
    const result = dualHazardAssessmentSchema.safeParse({
      drought,
      flood: { ...flood, level: "severe" },
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty reasoning in either hazard", () => {
    const result = dualHazardAssessmentSchema.safeParse({
      drought: { ...drought, reasoning: "" },
      flood,
    });
    expect(result.success).toBe(false);
  });
});

describe("healthRiskSchema", () => {
  const base = {
    disease: "AWD / cholera outbreak risk",
    risk_level: "warning",
    window_start_weeks: 1,
    window_end_weeks: 4,
    cited_rule_codes: ["FL-01"],
    rationale: "Flood contaminates shallow wells.",
  };

  it("accepts a well-formed health risk row", () => {
    const result = healthRiskSchema.safeParse(base);
    expect(result.success).toBe(true);
  });

  it("rejects a row with no cited rules", () => {
    const result = healthRiskSchema.safeParse({ ...base, cited_rule_codes: [] });
    expect(result.success).toBe(false);
  });

  it("rejects a window where end is before start", () => {
    const result = healthRiskSchema.safeParse({
      ...base,
      window_start_weeks: 5,
      window_end_weeks: 2,
    });
    expect(result.success).toBe(false);
  });

  it("rejects a negative week", () => {
    const result = healthRiskSchema.safeParse({ ...base, window_start_weeks: -1 });
    expect(result.success).toBe(false);
  });
});

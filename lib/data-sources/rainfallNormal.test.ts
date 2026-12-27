import { describe, expect, it } from "vitest";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { rainfallText, storedRainfall } from "@/lib/rainfallText";
import { normalPer5Days, rainfallPctUse, rainfallReading } from "./rainfallNormal";

describe("rainfall percentage cut-offs", () => {
  it.each([
    [0.4, "ignored"],
    [2.99, "ignored"],
    [3, "unreliable"],
    [4.99, "unreliable"],
    [5, "reliable"],
  ])("a normal of %s mm in 5 days makes the percentage %s", (normal, use) => {
    expect(rainfallPctUse(normal)).toBe(use);
  });

  it("scales the monthly normal by the days in that month", () => {
    expect(normalPer5Days(31, "2026-12-16")).toBe(5);
    expect(normalPer5Days(28, "2026-02-01")).toBe(5);
    expect(normalPer5Days(29, "2028-02-26")).toBe(5);
  });

  it("drops a percentage that has no normal to judge it by", () => {
    const row = { region_id: "r", period_start: "2026-12-16", period_end: "2026-12-20", rainfall_mm: 1, rainfall_anomaly_pct: -80 };
    expect(rainfallReading({ ...row, climatology_baselines: null })).toMatchObject({ anomalyPct: null, pctUse: null });
    expect(rainfallReading({ ...row, climatology_baselines: { mean_value: 6.2 } })).toMatchObject({ anomalyPct: -80, pctUse: "ignored" });
  });
});

describe("rainfallText", () => {
  const show = (value: object) => rainfallText(storedRainfall(value), dictionaries.en);
  it("shows millimetres only, or the percentage with its label", () => {
    expect(show({ rainfallMm: 0.1, rainfallAnomalyPct: -88, normalPer5DaysMm: 0.6 })).not.toContain("88");
    expect(show({ rainfallMm: 1, rainfallAnomalyPct: -75, normalPer5DaysMm: 4 })).toMatch(/1\.0 mm \(-75%.*unreliable/);
    expect(show({ rainfallMm: 9, rainfallAnomalyPct: -10, normalPer5DaysMm: 10 })).toBe("Observed rainfall: 9.0 mm (-10% vs. the 1991–2020 normal)");
  });
  it("still shows the percentage an older assessment was made with", () => {
    expect(show({ rainfallMm: 0.1, rainfallAnomalyPct: -88 })).toContain("-88%");
  });
});

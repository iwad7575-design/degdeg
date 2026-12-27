import { describe, expect, it } from "vitest";
import { checklistsAtWatch, type ReadinessChecklist } from "./readiness";
import { HAZARD_LEVELS } from "./hazard-levels";

const checklist = (rule_code: string, hazard: "drought" | "flood"): ReadinessChecklist => ({
  rule_code,
  hazard,
  title_so: "",
  title_en: "",
  steps: [],
  reviewed_by_name: "",
  reviewed_at: "2026-01-01",
  version: 1,
  bureau_reviewed_at: null,
});
const all = [checklist("DR-01", "drought"), checklist("DR-02", "drought"), checklist("FL-01", "flood")];

describe("checklistsAtWatch", () => {
  it("shows a hazard's checklists at watch and at no other level", () => {
    const shown = HAZARD_LEVELS.map((level) => checklistsAtWatch(all, [{ hazard: "drought", level }]).length);
    expect(Object.fromEntries(HAZARD_LEVELS.map((level, i) => [level, shown[i]]))).toEqual({
      low: 0,
      watch: 2,
      warning: 0,
      emergency: 0,
    });
  });

  it("decides each hazard separately", () => {
    const codes = checklistsAtWatch(all, [
      { hazard: "drought", level: "warning" },
      { hazard: "flood", level: "watch" },
    ]).map((c) => c.rule_code);
    expect(codes).toEqual(["FL-01"]);
  });

  it("shows nothing for a district with no level", () => {
    expect(checklistsAtWatch(all, [])).toEqual([]);
  });
});

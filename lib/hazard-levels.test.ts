import { describe, expect, it } from "vitest";
import { computeHazardNeedsReview, HAZARD_LEVELS } from "./hazard-levels";

describe("computeHazardNeedsReview", () => {
  it("holds every warning and emergency, and nothing else", () => {
    expect(HAZARD_LEVELS.filter((level) => computeHazardNeedsReview(level))).toEqual(["warning", "emergency"]);
  });

  it("takes no confidence, so a confident warning can never skip review", () => {
    expect(computeHazardNeedsReview).toHaveLength(1);
  });
});

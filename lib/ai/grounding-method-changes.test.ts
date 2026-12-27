import { describe, expect, it } from "vitest";
import { methodChangesInWindow } from "./grounding-method-changes";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Sources flagged for the weekly outlook that ends at `end`. */
function flaggedFor(end: string): string[] {
  const periodEnd = new Date(end);
  return methodChangesInWindow(new Date(periodEnd.getTime() - 7 * DAY_MS), periodEnd).map((c) => c.sourceId);
}

describe("methodChangesInWindow", () => {
  it.each([
    ["the week it began", "2026-12-08T12:00:00Z"],
    ["a week entirely inside it", "2026-12-20T12:00:00Z"],
    ["the week it ended", "2026-12-29T12:00:00Z"],
    ["a baseline taken on its last day", "2027-01-03T12:00:00Z"],
    ["a baseline taken early the next morning, before that day's assessments", "2027-01-04T01:00:00Z"],
  ])("flags the stale CHIRPS period for %s", (_name, end) => {
    expect(flaggedFor(end)).toContain("chirps-rainfall-stale");
  });

  it("does not flag it before it began or once both sides are clear of it", () => {
    expect(flaggedFor("2026-12-07T23:00:00Z")).not.toContain("chirps-rainfall-stale");
    expect(flaggedFor("2027-01-06T12:00:00Z")).toEqual([]);
  });

  it("flags the dry-season cut-offs in any week whose baseline came before the first run with them", () => {
    expect(flaggedFor("2026-12-28T12:00:00Z")).toContain("chirps-dry-season-cutoffs");
    expect(flaggedFor("2027-01-03T12:00:00Z")).toContain("chirps-dry-season-cutoffs");
    expect(flaggedFor("2027-01-05T12:00:00Z")).not.toContain("chirps-dry-season-cutoffs");
  });

  it("still flags a one-off change only when it falls inside the window", () => {
    expect(flaggedFor("2026-08-20T10:00:00Z")).toContain("chirps-rainfall");
    expect(flaggedFor("2026-08-24T10:00:00Z")).toEqual([]);
  });
});

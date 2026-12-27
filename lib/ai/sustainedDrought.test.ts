import { describe, expect, it } from "vitest";
import { sustainedDrought, type CdiDekad } from "./sustainedDrought";

const NOW = new Date("2026-12-27T12:00:00Z");
const ends: Record<string, string> = {
  "2026-10-11": "2026-10-20",
  "2026-10-01": "2026-10-10",
  "2026-09-21": "2026-09-30",
  "2026-09-11": "2026-09-20",
};
const dekad = (dekadStart: string, cdiClass: string): CdiDekad => ({ dekadStart, dekadEnd: ends[dekadStart], cdiClass });

describe("sustainedDrought", () => {
  it("counts warning and alert dekads in a row and states the age", () => {
    const fact = sustainedDrought(
      [dekad("2026-10-11", "warning"), dekad("2026-10-01", "alert"), dekad("2026-09-21", "watch")],
      NOW,
    );
    expect(fact.dekadsInARow).toBe(2);
    expect(fact.endedBy).toBe("lower_level");
    expect(fact.text).toBe(
      "CDI at warning or alert level for 2 dekads in a row, latest 2026-10-11 to 2026-10-20, 77 days old.",
    );
  });

  it("does not depend on the order of the rows", () => {
    expect(sustainedDrought([dekad("2026-10-01", "alert"), dekad("2026-10-11", "warning")], NOW).dekadsInARow).toBe(2);
  });

  it("crosses a month boundary", () => {
    const rows = [dekad("2026-10-11", "alert"), dekad("2026-10-01", "alert"), dekad("2026-09-21", "alert")];
    expect(sustainedDrought(rows, NOW).dekadsInARow).toBe(3);
  });

  it("a recovering dekad ends the count", () => {
    const fact = sustainedDrought([dekad("2026-10-11", "partial_recovery"), dekad("2026-10-01", "alert")], NOW);
    expect(fact).toMatchObject({ dekadsInARow: 0, endedBy: "lower_level" });
    expect(fact.text).toContain("77 days old");
  });

  it("a missing dekad stops the count without skipping over it", () => {
    const fact = sustainedDrought([dekad("2026-10-11", "alert"), dekad("2026-09-21", "alert")], NOW);
    expect(fact).toMatchObject({ dekadsInARow: 1, endedBy: "no_reading" });
  });

  it("ignores readings more than 100 days old", () => {
    const rows = [dekad("2026-10-11", "alert"), dekad("2026-10-01", "alert")];
    // 1 October is 100 days old on 9 January 2027 and 101 on the 10th.
    expect(sustainedDrought(rows, new Date("2027-01-09T00:00:00Z")).dekadsInARow).toBe(2);
    expect(sustainedDrought(rows, new Date("2027-01-10T00:00:00Z"))).toMatchObject({
      dekadsInARow: 1,
      endedBy: "no_reading",
    });
  });

  it("is unknown with no usable reading at all", () => {
    expect(sustainedDrought([], NOW)).toMatchObject({ dekadsInARow: 0, endedBy: "no_reading" });
    expect(sustainedDrought([], NOW).text).toMatch(/^Unknown/);
  });
});

import { describe, expect, it } from "vitest";
import { lastRainySeason } from "./seasonRainfall";

// Normals of Ayisha (north, rain in March-May and July-September) and Dolobay (south, no July-September rain).
const north = new Map([8, 8, 28, 41, 29, 7, 37, 53, 34, 17, 9, 4].map((mm, i) => [i + 1, mm]));
const south = new Map([0, 2, 24, 100, 49, 3, 3, 0, 4, 46, 45, 6].map((mm, i) => [i + 1, mm]));

/** One reading per 5-day period from `from` to `to`, all with the same rain. */
function readings(from: string, to: string, mm = 1) {
  const rows = [];
  for (let d = new Date(from); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.getUTCDate();
    if (![1, 6, 11, 16, 21, 26].includes(day)) continue;
    const end = new Date(d);
    if (day === 26) end.setUTCMonth(end.getUTCMonth() + 1, 0);
    else end.setUTCDate(day + 4);
    rows.push({ period_start: d.toISOString().slice(0, 10), period_end: end.toISOString().slice(0, 10), rainfall_mm: mm });
  }
  return rows;
}
const all = readings("2026-03-01", "2026-12-20");
const dec28 = new Date("2026-12-28T03:00:00Z");

describe("lastRainySeason", () => {
  it("uses July-September in the north and October-December in the south", () => {
    expect(lastRainySeason(all, north, dec28)).toMatchObject({ season: "karan", rainfallMm: 18, lastDay: "2026-09-30" });
    expect(lastRainySeason(all, south, dec28)).toMatchObject({ season: "deyr", rainfallMm: 16, lastDay: "2026-12-20" });
  });

  it("compares a whole season with its whole normal, and a season under way with the same days", () => {
    expect(lastRainySeason(all, north, dec28)!.normalMm).toBeCloseTo(37 + 53 + 34);
    expect(lastRainySeason(all, south, dec28)!.normalMm).toBeCloseTo(46 + 45 + (6 * 20) / 31);
  });

  it("gives nothing when a reading or a monthly normal is missing, instead of a false poor season", () => {
    expect(lastRainySeason(all.filter((r) => r.period_start !== "2026-08-01"), north, dec28)).toBeNull();
    expect(lastRainySeason(readings("2026-08-06", "2026-12-20"), north, dec28)).toBeNull();
    expect(lastRainySeason(all, new Map([...north].filter(([m]) => m !== 1)), dec28)).toBeNull();
    expect(lastRainySeason([], north, dec28)).toBeNull();
  });

  it("does not judge a season before its last month has a reading", () => {
    expect(lastRainySeason(all, south, new Date("2026-11-30T03:00:00Z"))).toMatchObject({ season: "gu" });
    expect(lastRainySeason(readings("2026-03-01", "2026-11-30"), south, new Date("2026-12-02T03:00:00Z"))).toBeNull();
  });

  it("goes back to the previous year's season early in the year", () => {
    const rows = [...readings("2026-07-01", "2026-12-31"), ...readings("2027-01-01", "2027-02-05")];
    const feb = new Date("2027-02-10T03:00:00Z");
    expect(lastRainySeason(rows, south, feb)).toMatchObject({ season: "deyr", year: 2026, lastDay: "2026-12-31" });
    expect(lastRainySeason(rows, north, feb)).toMatchObject({ season: "karan", year: 2026 });
  });
});

import { describe, expect, it } from "vitest";
import { daysSince, readingAge } from "./freshness";

const now = new Date("2026-12-27T03:00:00Z");
const daysAgo = (n: number) => new Date(Date.UTC(2026, 11, 27 - n)).toISOString().slice(0, 10);

/** A period whose measured end is n days ago; the other end is deliberately absurd so using it would fail. */
const endingDaysAgo = (n: number) => ({ periodStart: "2020-01-01", periodEnd: daysAgo(n) });
const startingDaysAgo = (n: number) => ({ periodStart: daysAgo(n), periodEnd: "2030-01-01" });

describe("readingAge", () => {
  it.each([
    ["chirps-rainfall", endingDaysAgo, 10, 15],
    ["ndvi-eviirs", endingDaysAgo, 15, 30],
    ["icpac-cdi", startingDaysAgo, 30, 100],
    ["glofas-discharge", endingDaysAgo, 0, 2],
  ] as const)("%s: labelled and excluded one day past each limit, not on it", (source, period, stale, exclude) => {
    expect(readingAge(source, period(stale), now)).toEqual({ ageDays: stale, freshness: "current" });
    expect(readingAge(source, period(stale + 1), now)?.freshness).toBe("stale");
    expect(readingAge(source, period(exclude), now)?.freshness).toBe("stale");
    expect(readingAge(source, period(exclude + 1), now)).toEqual({ ageDays: exclude + 1, freshness: "expired" });
  });

  it("excludes the readings that went unnoticed in December 2026", () => {
    expect(readingAge("chirps-rainfall", { periodStart: "2026-11-21", periodEnd: "2026-11-25" }, now)).toEqual({
      ageDays: 32,
      freshness: "expired",
    });
    expect(readingAge("glofas-discharge", { periodStart: "2026-12-09", periodEnd: "2026-12-09" }, now)?.freshness).toBe(
      "expired",
    );
  });

  it("has no limit for open-meteo", () => {
    expect(readingAge("open-meteo", endingDaysAgo(500), now)).toBeNull();
  });
});

describe("daysSince", () => {
  it("counts calendar days whatever the time of day, and is negative for the future", () => {
    expect(daysSince("2026-12-26", new Date("2026-12-27T00:00:01Z"))).toBe(1);
    expect(daysSince("2026-12-26T23:59:59+00:00", new Date("2026-12-27T23:59:59Z"))).toBe(1);
    expect(daysSince("2026-12-28", now)).toBe(-1);
  });
});

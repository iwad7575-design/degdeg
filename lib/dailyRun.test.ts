import { describe, expect, it } from "vitest";
import { dailyRun, failedForMost, mostCommonDay, type RunRow } from "./dailyRun";

const run = (zone: string | null, day: string, succeeded_count: number): RunRow => ({
  zone,
  started_at: `${day}T03:30:00+00:00`,
  succeeded_count,
});
const at = (time: string) => new Date(`2026-12-28T${time}Z`);

describe("dailyRun", () => {
  it("adds up the zones of the day", () => {
    const runs = [run("Afder", "2026-12-28", 9), run("Siti", "2026-12-28", 8), run("Siti", "2026-12-27", 11)];
    expect(dailyRun(runs, at("09:00:00"))).toEqual({ day: "2026-12-28", isToday: true, updated: 17 });
  });

  it("counts a zone once when it was run again", () => {
    const runs = [run("Afder", "2026-12-28", 0), run("Afder", "2026-12-28", 9), run("Afder", "2026-12-28", 9)];
    expect(dailyRun(runs, at("09:00:00")).updated).toBe(9);
  });

  it("accepts one run over every district", () => {
    expect(dailyRun([run(null, "2026-12-28", 100), run("Afder", "2026-12-28", 9)], at("09:00:00")).updated).toBe(100);
  });

  it("does not judge today's run before it is due", () => {
    const runs = [run("Afder", "2026-12-28", 0), run(null, "2026-12-27", 100)];
    expect(dailyRun(runs, at("04:00:00"))).toEqual({ day: "2026-12-27", isToday: false, updated: 100 });
  });

  it("counts a run that never started as a failure", () => {
    expect(failedForMost(dailyRun([], at("09:00:00")), 100)).toBe(true);
  });
});

describe("failedForMost", () => {
  it.each([
    [0, true],
    [49, true],
    [50, false],
    [100, false],
  ])("%i of 100 updated: %s", (updated, failed) => {
    expect(failedForMost({ day: "2026-12-28", isToday: true, updated }, 100)).toBe(failed);
  });
});

describe("mostCommonDay", () => {
  it("ignores the few levels from another day", () => {
    expect(mostCommonDay(["2026-12-27T03:31:00+00:00", "2026-12-27T04:01:00+00:00", "2026-12-28T03:31:00+00:00"])).toBe("2026-12-27");
    expect(mostCommonDay([])).toBeNull();
  });
});

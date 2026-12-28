/** The daily run starts at 03:30 UTC and is finished by 04:30. Until this hour the latest run to judge is the day before's. */
const RUN_DUE_HOUR_UTC = 5;
const EAST_AFRICA_OFFSET_HOURS = 3;

export type RunRow = { zone: string | null; started_at: string; succeeded_count: number };

export type DailyRun = {
  /** Day of the latest run that should be finished, "YYYY-MM-DD". */
  day: string;
  /** False in the hours after midnight in East Africa, when that run was yesterday's. */
  isToday: boolean;
  /** Districts it updated. */
  updated: number;
};

const dayAfterShift = (now: Date, hours: number) => new Date(now.getTime() + hours * 3_600_000).toISOString().slice(0, 10);

export function latestRunDay(now: Date): string {
  return dayAfterShift(now, -RUN_DUE_HOUR_UTC);
}

/** Zones run separately, and one can be run again by hand, so each zone counts once, at its best. A run without a zone covers every district. */
export function dailyRun(runs: RunRow[], now: Date): DailyRun {
  const day = latestRunDay(now);
  const best = new Map<string | null, number>();
  for (const run of runs) {
    if (new Date(run.started_at).toISOString().slice(0, 10) !== day) continue;
    best.set(run.zone, Math.max(best.get(run.zone) ?? 0, run.succeeded_count));
  }
  const wholeRegion = best.get(null) ?? 0;
  best.delete(null);
  const byZone = [...best.values()].reduce((sum, n) => sum + n, 0);
  return { day, isToday: day === dayAfterShift(now, EAST_AFRICA_OFFSET_HOURS), updated: Math.max(wholeRegion, byZone) };
}

/** The dashboard says so when most districts were not updated. */
export function failedForMost(run: DailyRun, districts: number): boolean {
  return run.updated < districts / 2;
}

/** The day most of the displayed levels come from. */
export function mostCommonDay(timestamps: string[]): string | null {
  const counts = new Map<string, number>();
  for (const timestamp of timestamps) {
    const day = timestamp.slice(0, 10);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] ?? null;
}

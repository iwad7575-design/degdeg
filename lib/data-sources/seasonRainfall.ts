/**
 * Total rainfall of a district's last main rainy season, against normal. Used
 * in the dry season, when the current 5-day percentage can't be trusted
 * (./rainfallNormal.ts): a poor season still matters after the rain has stopped.
 *
 * The choice of season and both cut-offs are Degdeg's own, set from its data.
 * They are stated on the methodology page, so change them together.
 */
export const SEASON_MIN_SHARE_PCT = 15;
export const SEASON_DRY_BELOW_PCT = 75;

export const RAINY_SEASONS = [
  { id: "gu", months: [3, 4, 5] },
  { id: "karan", months: [7, 8, 9] },
  { id: "deyr", months: [10, 11, 12] },
] as const;
export type RainySeasonId = (typeof RAINY_SEASONS)[number]["id"];

export type SeasonRainfall = {
  season: RainySeasonId;
  year: number;
  rainfallMm: number;
  /** Normal for the same days as rainfallMm, so a season still under way compares like with like. */
  normalMm: number;
  pctOfNormal: number;
  /** Share of a normal year's rain that this season brings. */
  shareOfYearPct: number;
  firstDay: string;
  lastDay: string;
};

type Reading = { period_start: string; period_end: string; rainfall_mm: number };

const isoDate = (year: number, month: number, day: number) =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/**
 * The latest season that has reached its last month and normally brings at
 * least SEASON_MIN_SHARE_PCT of the year's rain. Null when a monthly normal or
 * any 5-day reading is missing: a gap would look like a poor season.
 */
export function lastRainySeason(
  readings: Reading[],
  /** Normal rainfall in mm by month, 1-12. */
  monthlyNormals: ReadonlyMap<number, number>,
  today: Date = new Date(),
): SeasonRainfall | null {
  let yearNormal = 0;
  for (let month = 1; month <= 12; month++) {
    const normal = monthlyNormals.get(month);
    if (normal === undefined) return null;
    yearNormal += normal;
  }
  if (yearNormal <= 0) return null;
  const share = (months: readonly number[]) => (100 * months.reduce((sum, m) => sum + monthlyNormals.get(m)!, 0)) / yearNormal;

  const now = today.toISOString().slice(0, 10);
  const thisYear = today.getUTCFullYear();
  const latest = [thisYear, thisYear - 1]
    .flatMap((year) => [...RAINY_SEASONS].reverse().map((s) => ({ ...s, year })))
    .find((s) => isoDate(s.year, s.months[2], 1) <= now && share(s.months) >= SEASON_MIN_SHARE_PCT);
  if (!latest) return null;

  const byStart = new Map(readings.map((r) => [r.period_start, r]));
  const newestStart = readings.reduce((max, r) => (r.period_start > max ? r.period_start : max), "");
  let rainfallMm = 0;
  let normalMm = 0;
  let lastDay = "";
  for (const month of latest.months) {
    const daysInMonth = new Date(Date.UTC(latest.year, month, 0)).getUTCDate();
    for (const day of [1, 6, 11, 16, 21, 26]) {
      const start = isoDate(latest.year, month, day);
      if (start > newestStart) break;
      const reading = byStart.get(start);
      if (!reading) return null;
      const days = day === 26 ? daysInMonth - 25 : 5;
      rainfallMm += reading.rainfall_mm;
      normalMm += (monthlyNormals.get(month)! * days) / daysInMonth;
      lastDay = reading.period_end;
    }
  }
  // Nothing from the season's last month yet: too early to judge the season.
  if (lastDay < isoDate(latest.year, latest.months[2], 1)) return null;

  return {
    season: latest.id,
    year: latest.year,
    rainfallMm,
    normalMm,
    pctOfNormal: (100 * rainfallMm) / normalMm,
    shareOfYearPct: share(latest.months),
    firstDay: isoDate(latest.year, latest.months[0], 1),
    lastDay,
  };
}

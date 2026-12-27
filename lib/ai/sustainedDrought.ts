import { daysSince, FRESHNESS_LIMITS } from "../data-sources/freshness";

/** One stored ICPAC reading. A dekad starts on the 1st, 11th or 21st of a month. */
export type CdiDekad = { dekadStart: string; dekadEnd: string; cdiClass: string };

/**
 * How many dekads in a row the drought indicator has been at warning or alert,
 * counting back from the newest usable one. `endedBy` says why the count
 * stopped: a dekad at a lower level, or a dekad with no usable reading. The
 * second one means the true count could be higher, so it is never a "no".
 */
export type SustainedDrought = {
  dekadsInARow: number;
  endedBy: "lower_level" | "no_reading";
  /** The fact as the AI is told it, always with the age of the newest reading. */
  text: string;
};

const DROUGHT_CLASSES: ReadonlySet<string> = new Set(["warning", "alert"]);

function previousDekadStart(dekadStart: string): string {
  const [year, month, day] = dekadStart.slice(0, 10).split("-").map(Number);
  const previous = day > 1 ? new Date(Date.UTC(year, month - 1, day - 10)) : new Date(Date.UTC(year, month - 2, 21));
  return previous.toISOString().slice(0, 10);
}

/** Impact rule DR-01 needs drought "sustained for 2 dekads". Decided here from stored readings, never by the AI. */
export function sustainedDrought(readings: CdiDekad[], now: Date = new Date()): SustainedDrought {
  const maxAge = FRESHNESS_LIMITS["icpac-cdi"].excludeAfterDays;
  const usable = new Map(
    readings
      .filter((r) => daysSince(r.dekadStart, now) <= maxAge)
      .map((r) => [r.dekadStart.slice(0, 10), r] as const),
  );
  const newest = [...usable.keys()].sort().at(-1);
  if (!newest) {
    return {
      dekadsInARow: 0,
      endedBy: "no_reading",
      text: `Unknown: there is no drought indicator (CDI) reading from the last ${maxAge} days.`,
    };
  }

  let dekadsInARow = 0;
  let dekad = newest;
  let reading = usable.get(dekad);
  while (reading && DROUGHT_CLASSES.has(reading.cdiClass)) {
    dekadsInARow += 1;
    dekad = previousDekadStart(dekad);
    reading = usable.get(dekad);
  }

  const latest = usable.get(newest)!;
  const age = `${latest.dekadStart.slice(0, 10)} to ${latest.dekadEnd.slice(0, 10)}, ${daysSince(newest, now)} days old`;
  const text =
    dekadsInARow === 0
      ? `CDI at "${latest.cdiClass}", below warning level, in the latest dekad (${age}).`
      : `CDI at warning or alert level for ${dekadsInARow} dekad${dekadsInARow === 1 ? "" : "s"} in a row, latest ${age}.` +
        (reading ? "" : " There is no usable reading for the dekad before those.");
  return { dekadsInARow, endedBy: reading ? "lower_level" : "no_reading", text };
}

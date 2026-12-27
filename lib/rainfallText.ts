import { rainfallPctUse, type RainfallPctUse } from "@/lib/data-sources/rainfallNormal";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { formatSignedPercent } from "@/lib/map-layers";

/** The CHIRPS part of a stored assessment. Ones made before the cut-offs have no normal, and show the percentage the AI was given. */
export function storedRainfall(value: object) {
  const { rainfallMm, rainfallAnomalyPct, normalPer5DaysMm } = value as Record<string, unknown>;
  return {
    mm: rainfallMm,
    pct: rainfallAnomalyPct,
    pctUse: typeof normalPer5DaysMm === "number" ? rainfallPctUse(normalPer5DaysMm) : null,
  };
}

/**
 * One observed rainfall reading in words, the same wherever it is shown.
 * Values are `unknown` because they come back off map features and stored JSON.
 */
export function rainfallText(
  reading: { mm: unknown; pct: unknown; pctUse: RainfallPctUse | null | undefined },
  t: Dictionary,
): string | null {
  if (typeof reading.mm !== "number") return null;
  const mm = t.panel.chirpsObservedTemplate.replace("{mm}", reading.mm.toFixed(1));
  if (reading.pctUse === "ignored") return `${mm} (${t.panel.rainPctIgnored})`;
  const pct = formatSignedPercent(reading.pct);
  if (pct.kind !== "value") return `${mm} (${t.panel.chirpsAnomalyUnavailable})`;
  const note = reading.pctUse === "unreliable" ? `; ${t.panel.rainPctUnreliable}` : "";
  return `${mm} (${t.panel.chirpsAnomalyTemplate.replace("{pct}", `${pct.text}%`)}${note})`;
}

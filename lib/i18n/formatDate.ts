import type { Language } from "./dictionaries";

/**
 * Long-form date ("1 June 2026" / "Juun 1, 2026"), used wherever a data
 * vintage or dekad/pentad date needs to be shown plainly -- shared so
 * RegionPanel.tsx and the map layer legend never drift apart on formatting.
 *
 * dekad_start/period_start etc. are plain `date` columns ("YYYY-MM-DD", no
 * time component) -- formatted with timeZone: "UTC" so the displayed
 * calendar date can't shift by a day depending on the viewer's local
 * timezone offset.
 */
export function formatLongDate(isoDate: string, lang: Language): string {
  return new Intl.DateTimeFormat(lang === "so" ? "so" : "en", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(isoDate));
}

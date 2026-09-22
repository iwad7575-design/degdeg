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

/**
 * Precise date+time ("Aug 19, 7:21 AM UTC"), for a `timestamptz` reading
 * (e.g. a fetch/generation instant) where the exact time matters, unlike
 * formatLongDate's plain-date columns -- e.g. surfacing staleness ("this
 * forecast is from yesterday's run, not today's") needs the hour, not just
 * the day. `template`'s one "{time}" placeholder is replaced with the
 * formatted string; see Dictionary.map.dataAsOfTemplate/panel.forecastAsOfTemplate.
 *
 * A real hydration mismatch (React #418) previously lived at this call
 * site (originally DashboardShell.tsx-local): without an explicit
 * `timeZone`, `.toLocaleString()` renders in the RUNTIME's local zone -- the
 * Vercel server (UTC) and a visitor's browser (whatever zone their device
 * is set to, e.g. EAT) produce two different strings for the same instant,
 * and Next.js's SSR output no longer matches what the client re-renders on
 * hydration. Pinning `timeZone: "UTC"` makes the output deterministic
 * regardless of where it runs; `timeZoneName: "short"` spells that out in
 * the string itself instead of leaving the reader to guess which zone the
 * label means.
 */
export function formatDateTime(iso: string, lang: Language, template: string): string {
  const formatted = new Date(iso).toLocaleString(lang === "so" ? "so" : "en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
  return template.replace("{time}", formatted);
}

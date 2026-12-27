import { INTL_LOCALE, type Language } from "./dictionaries";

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
  return new Intl.DateTimeFormat(INTL_LOCALE[lang], {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(isoDate));
}

// Written out because browsers can't be relied on for Somali: Chrome prints the
// month in English, Node in another spelling.
// TODO(so): translator review
const SOMALI_MONTHS = [
  "Janaayo", "Febraayo", "Maarso", "Abriil", "Maajo", "Juun",
  "Luulyo", "Agoosto", "Sebtembar", "Oktoobar", "Nofembar", "Disembar",
];

/** A plain date column, with Somali as "27 Disembar 2026". */
export function formatReviewDate(isoDate: string, lang: Language): string {
  if (lang !== "so") return formatLongDate(isoDate, lang);
  const [year, month, day] = isoDate.split("-").map(Number);
  return `${day} ${SOMALI_MONTHS[month - 1]} ${year}`;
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
 *
 * Both formatters here take their locale from INTL_LOCALE and both pin
 * timeZone. Adding a locale is exactly where an unpinned zone would
 * reintroduce #418 -- a new locale changes the rendered string's shape, so
 * the resulting mismatch reads like a translation bug rather than a timezone
 * one. Every Intl call in this file must keep an explicit timeZone.
 */
export function formatDateTime(iso: string, lang: Language, template: string): string {
  const formatted = new Date(iso).toLocaleString(INTL_LOCALE[lang], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
  return template.replace("{time}", formatted);
}

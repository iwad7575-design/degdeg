import { CircleCheck, CircleDashed, Eye, TriangleAlert, Siren, type LucideIcon } from "lucide-react";

export const HAZARD_LEVELS = ["low", "watch", "warning", "emergency"] as const;
export type HazardLevel = (typeof HAZARD_LEVELS)[number];

export const HAZARD_TYPES = ["drought", "flood"] as const;
export type HazardType = (typeof HAZARD_TYPES)[number];

/** Why the newest assessment is not the one on show: nobody has reviewed it yet, or a reviewer rejected it. */
export type HeldStatus = "pending" | "rejected";

/** Higher = more severe. Used to rank a woreda's max level across hazards. */
export const LEVEL_SEVERITY: Record<HazardLevel, number> = {
  low: 0,
  watch: 1,
  warning: 2,
  emergency: 3,
};

/**
 * Choropleth fill + badge colors, consistent across the map and side panel.
 * "low" is shifted toward teal (rather than pure grass-green) and every
 * step is deepened from the original -400 shades specifically so the ramp
 * stays distinguishable under deuteranopia/protanopia simulation, where
 * pure green and red desaturate toward each other -- teal reads as
 * distinctly blue-leaning even then. The watch->warning->emergency step is
 * a monotonic lightness/saturation increase, not hue alone, which is the
 * standard technique for a colorblind-safe sequential severity ramp.
 * Colour is never the only signal anywhere it's used -- always paired with
 * a text label, and an icon at the more prominent call sites (legend,
 * map hover tooltip).
 */
export const LEVEL_COLORS: Record<HazardLevel | "none", string> = {
  none: "#d4d4d8", // zinc-300 — no data yet
  low: "#0d9488", // teal-600
  watch: "#ca8a04", // yellow-600 (deep gold, not pale yellow)
  warning: "#ea580c", // orange-600
  emergency: "#dc2626", // red-600
};

export const LEVEL_BADGE_CLASSES: Record<HazardLevel | "none", string> = {
  none: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  low: "bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-300",
  watch: "bg-yellow-100 text-yellow-900 dark:bg-yellow-950 dark:text-yellow-300",
  warning: "bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-300",
  emergency: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-300",
};

/**
 * Small severity glyph so level is never conveyed by color alone at a
 * glance (legend, map hover tooltip). "none" gets its own dashed-circle
 * glyph, distinct from "low"'s solid checkmark -- "not yet assessed" and
 * "assessed as low risk" are different claims and must never look the same.
 */
export const LEVEL_ICONS: Record<HazardLevel | "none", LucideIcon> = {
  none: CircleDashed,
  low: CircleCheck,
  watch: Eye,
  warning: TriangleAlert,
  emergency: Siren,
};

/**
 * Which hazard assessments wait for a person before the public sees them:
 * every warning and every emergency, whatever the AI's confidence. Low and
 * watch publish by themselves.
 *
 * Confidence is deliberately not an input. From August to December 2026 only
 * low-confidence warnings were held, so 1,963 drought warnings with medium or
 * high confidence were published without anyone checking them. In December the
 * AI was confident about rainfall data that was weeks out of date.
 */
export function computeHazardNeedsReview(level: HazardLevel): boolean {
  return level === "warning" || level === "emergency";
}

/**
 * Section C (Recommended Actions layer): an action with min_level = null is
 * shown at every level (the fail-open default for migrated rules-table
 * actions, which never carried a tier). Otherwise it's shown once the
 * current level is at least as severe as min_level -- the "low = routine,
 * watch = enhanced monitoring, warning/emergency = full set" ladder from
 * Section B, implemented as a per-action threshold an admin sets in
 * /admin/actions rather than a hardcoded rule in any component.
 */
export function isActionApplicableAtLevel(
  minLevel: HazardLevel | null,
  currentLevel: HazardLevel,
): boolean {
  if (minLevel === null) return true;
  return LEVEL_SEVERITY[currentLevel] >= LEVEL_SEVERITY[minLevel];
}

export function maxLevel(levels: (HazardLevel | null | undefined)[]): HazardLevel | "none" {
  let max: HazardLevel | "none" = "none";
  for (const level of levels) {
    if (!level) continue;
    if (max === "none" || LEVEL_SEVERITY[level] > LEVEL_SEVERITY[max]) {
      max = level;
    }
  }
  return max;
}

export const HAZARD_LEVELS = ["low", "watch", "warning", "emergency"] as const;
export type HazardLevel = (typeof HAZARD_LEVELS)[number];

export const HAZARD_TYPES = ["drought", "flood"] as const;
export type HazardType = (typeof HAZARD_TYPES)[number];

/** Higher = more severe. Used to rank a woreda's max level across hazards. */
export const LEVEL_SEVERITY: Record<HazardLevel, number> = {
  low: 0,
  watch: 1,
  warning: 2,
  emergency: 3,
};

/** Choropleth fill + badge colors, consistent across the map and side panel. */
export const LEVEL_COLORS: Record<HazardLevel | "none", string> = {
  none: "#d4d4d8", // zinc-300 — no data yet
  low: "#4ade80", // green-400
  watch: "#facc15", // yellow-400
  warning: "#fb923c", // orange-400
  emergency: "#f87171", // red-400
};

export const LEVEL_BADGE_CLASSES: Record<HazardLevel | "none", string> = {
  none: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  low: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
  watch: "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300",
  warning: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300",
  emergency: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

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

import type { HazardLevel, HazardType } from "@/lib/hazard-levels";

export type ReadinessChecklist = {
  rule_code: string;
  hazard: HazardType;
  title_so: string;
  title_en: string;
  steps: { so: string; en: string }[];
};

/**
 * Checklists to show for a district. Only at watch: at warning and above the
 * rule itself applies, and its health risk carries the actions.
 */
export function checklistsAtWatch(
  checklists: ReadinessChecklist[],
  hazards: { hazard: HazardType; level: HazardLevel }[],
): ReadinessChecklist[] {
  const atWatch = new Set(hazards.filter((h) => h.level === "watch").map((h) => h.hazard));
  return checklists.filter((c) => atWatch.has(c.hazard));
}

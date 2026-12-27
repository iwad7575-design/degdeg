import { CircleCheck, CircleDashed, Eye, TriangleAlert, Siren, type LucideIcon } from "lucide-react";
import type { HazardLevel } from "./hazard-levels";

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

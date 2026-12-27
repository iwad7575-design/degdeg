"use client";

import { CircleAlert } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import type { ReadingAge } from "@/lib/data-sources/freshness";

/** Renders nothing for a reading within its age limit, or a source that has none. */
export function StaleBadge({ sourceId, age }: { sourceId: string; age: ReadingAge | null }) {
  const { t } = useLanguage();
  if (!age || age.freshness === "current") return null;
  const isExpired = age.freshness === "expired";
  const template =
    sourceId === "glofas-discharge"
      ? isExpired
        ? t.freshness.expiredForecastTemplate
        : t.freshness.staleForecastTemplate
      : isExpired
        ? t.freshness.expiredTemplate
        : t.freshness.staleTemplate;
  return (
    <span className="inline-flex w-fit items-center gap-1 rounded-md border border-amber-600/40 bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-950 not-italic dark:bg-amber-950 dark:text-amber-200">
      <CircleAlert className="h-3 w-3 shrink-0" aria-hidden />
      {template.replace("{days}", String(age.ageDays))}
    </span>
  );
}

"use client";

import { CircleAlert } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { formatReviewDate } from "@/lib/i18n/formatDate";

export type RunFailure = { isToday: boolean; levelsFrom: string };

/** Shown when the latest daily run updated fewer than half of the districts (lib/dailyRun.ts). */
export function RunFailedNotice({ failure }: { failure: RunFailure }) {
  const { lang, t } = useLanguage();
  const template = failure.isToday ? t.map.runFailedTodayTemplate : t.map.runFailedTemplate;
  return (
    <p
      role="status"
      className="flex items-start gap-2 border-b border-amber-600/40 bg-amber-100 px-4 py-2 text-sm font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-200"
    >
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      {template.replace("{date}", formatReviewDate(failure.levelsFrom, lang))}
    </p>
  );
}

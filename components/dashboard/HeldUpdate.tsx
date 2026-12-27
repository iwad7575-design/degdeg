"use client";

import { Hourglass } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { formatLongDate } from "@/lib/i18n/formatDate";
import type { HeldStatus } from "@/lib/hazard-levels";

/**
 * Goes with a level whose newest assessment is not published, so the older level
 * never looks current. `publishedFrom` is the date of the level on show, or null
 * when nothing has been published yet. Renders nothing when the level is current.
 */
export function HeldUpdate({ status, publishedFrom }: { status: HeldStatus | null; publishedFrom: string | null }) {
  const { t, lang } = useLanguage();
  if (!status) return null;
  return (
    <span className="flex flex-col items-start gap-0.5">
      {publishedFrom && (
        <span className="text-[11px] text-muted-foreground">
          {t.heldUpdate.lastPublishedTemplate.replace("{date}", formatLongDate(publishedFrom, lang))}
        </span>
      )}
      <span className="inline-flex w-fit items-center gap-1 rounded-md border border-amber-600/40 bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-200">
        <Hourglass className="h-3 w-3 shrink-0" aria-hidden />
        {status === "rejected" ? t.heldUpdate.rejected : t.heldUpdate.pending}
      </span>
    </span>
  );
}

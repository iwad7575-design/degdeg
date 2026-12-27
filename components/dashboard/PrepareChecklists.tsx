"use client";

import { Square } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { contentLanguage } from "@/lib/i18n/dictionaries";
import { formatReviewDate } from "@/lib/i18n/formatDate";
import type { ReadinessChecklist } from "@/lib/readiness";

/** Readiness steps for a district at watch. Kept visually apart from the health impacts, because these predict nothing. */
export function PrepareChecklists({ checklists, isHeld }: { checklists: ReadinessChecklist[]; isHeld: boolean }) {
  const { lang, t } = useLanguage();
  const content = contentLanguage(lang);
  return (
    <section>
      <h3 className="text-sm font-medium text-muted-foreground">{t.panel.prepareTitle}</h3>
      <p className="mb-2 text-xs text-muted-foreground">{t.panel.prepareIntro}</p>
      {isHeld && <p className="mb-2 text-xs text-muted-foreground">{t.panel.prepareHeldNote}</p>}
      <div className="flex flex-col gap-3">
        {checklists.map((checklist) => (
          <div key={checklist.rule_code} className="rounded-lg border border-dashed border-border p-3">
            <p className="mb-1.5 text-sm font-medium text-foreground">
              {content === "so" ? checklist.title_so : checklist.title_en}
            </p>
            <ul className="flex flex-col gap-1.5">
              {checklist.steps.map((step) => (
                <li key={step.en} className="flex items-start gap-1.5 text-xs leading-snug text-foreground">
                  <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  {step[content]}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
              {t.panel.prepareReviewedTemplate
                .replace("{name}", checklist.reviewed_by_name)
                .replace("{date}", formatReviewDate(checklist.reviewed_at, lang))}
              <br />
              {checklist.bureau_reviewed_at
                ? t.panel.prepareBureauReviewedTemplate
                    .replace("{version}", String(checklist.version))
                    .replace("{date}", formatReviewDate(checklist.bureau_reviewed_at, lang))
                : t.panel.prepareBureauPendingTemplate.replace("{version}", String(checklist.version))}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

"use client";

import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { HAZARD_LEVELS, LEVEL_COLORS } from "@/lib/hazard-levels";

export function Legend() {
  const { t } = useLanguage();

  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-md border bg-background/90 p-2.5 text-xs shadow-sm backdrop-blur">
      <p className="mb-1.5 font-medium">{t.map.legendTitle}</p>
      <ul className="space-y-1">
        {HAZARD_LEVELS.map((level) => (
          <li key={level} className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ backgroundColor: LEVEL_COLORS[level] }}
            />
            <span>{t.level[level]}</span>
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-sm"
            style={{ backgroundColor: LEVEL_COLORS.none }}
          />
          <span>{t.level.none}</span>
        </li>
      </ul>
    </div>
  );
}

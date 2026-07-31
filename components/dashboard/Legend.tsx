"use client";

import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { HAZARD_LEVELS, LEVEL_COLORS, LEVEL_ICONS } from "@/lib/hazard-levels";

export function Legend() {
  const { t } = useLanguage();

  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-10 max-w-[min(220px,60vw)] rounded-lg border border-border bg-popover/95 p-3 text-xs shadow-md backdrop-blur-sm">
      <p className="mb-2 font-heading text-xs font-semibold text-foreground">{t.map.legendTitle}</p>
      <ul className="flex flex-col gap-1.5">
        {HAZARD_LEVELS.map((level) => {
          const Icon = LEVEL_ICONS[level];
          return (
            <li key={level} className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                style={{ backgroundColor: LEVEL_COLORS[level] }}
                aria-hidden
              />
              <Icon className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
              <span className="text-foreground">{t.level[level]}</span>
            </li>
          );
        })}
        <li className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-sm"
            style={{ backgroundColor: LEVEL_COLORS.none }}
            aria-hidden
          />
          <LEVEL_ICONS.none className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
          <span className="text-foreground">{t.level.none}</span>
        </li>
      </ul>
    </div>
  );
}

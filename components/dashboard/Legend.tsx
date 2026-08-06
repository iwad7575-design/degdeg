"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Info } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { HAZARD_LEVELS, LEVEL_COLORS, LEVEL_ICONS } from "@/lib/hazard-levels";

/**
 * Collapsible control (defaults closed on every breakpoint -- a compact
 * swatch-strip pill, not a card permanently covering part of the map).
 * Expands in place on tap/click; native disclosure semantics via
 * aria-expanded rather than a separate modal/popover.
 */
export function Legend() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <div className="absolute bottom-3 left-3 z-10 max-w-[min(240px,70vw)]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-11 items-center gap-2 rounded-lg border border-border bg-popover/95 px-3 text-xs font-semibold text-foreground shadow-md backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span className="flex gap-0.5" aria-hidden>
          {HAZARD_LEVELS.map((level) => (
            <span
              key={level}
              className="h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: LEVEL_COLORS[level] }}
            />
          ))}
        </span>
        {t.map.legendTitle}
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
        )}
      </button>

      {open && (
        <div className="mt-1.5 rounded-lg border border-border bg-popover/95 p-3 text-xs shadow-md backdrop-blur-sm">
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
          <Link
            href="/about/methodology#levels"
            className="mt-2 flex items-center gap-1 border-t border-border pt-2 text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Info className="h-3 w-3 shrink-0" aria-hidden />
            {t.map.legendWhoLink}
          </Link>
        </div>
      )}
    </div>
  );
}

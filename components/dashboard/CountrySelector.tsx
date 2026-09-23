"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Globe } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { COUNTRY_IDS, type CountryFilter } from "./HazardMap";

const OPTIONS: CountryFilter[] = ["all", ...COUNTRY_IDS];

/**
 * Multi-country demo layer's country selector (All/Ethiopia/Kenya/Uganda/
 * South Africa) -- see regions.country_iso3. Mirrors LayerControl.tsx's
 * collapsible-pill pattern exactly (same disclosure/radiogroup shape), but
 * placed bottom-right: top-left is LayerControl (z-30), bottom-left is
 * Legend (z-10), top-right is MapLibre's own NavigationControl -- bottom-
 * right is the one corner nothing else uses.
 */
export function CountrySelector({
  country,
  onChange,
  countryCount,
}: {
  country: CountryFilter;
  onChange: (country: CountryFilter) => void;
  /** Distinct countries present in the loaded regions -- counted from the data, not written here. Omitted when unknown, in which case the note is not rendered at all. */
  countryCount?: number;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  const label = country === "all" ? t.countrySelector.all : t.countrySelector[country];

  return (
    <div className="absolute right-3 bottom-3 z-20 max-w-[min(200px,70vw)]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-11 items-center gap-2 rounded-lg border border-border bg-popover/95 px-3 text-xs font-semibold text-foreground shadow-md backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Globe className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="truncate">{label}</span>
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
        )}
      </button>

      {/* Names Ethiopia as the only operational country right under the
          selector, so a reviewer switching to Kenya can't read the empty
          hazard layer as a data failure -- or, worse, read a coloured
          measurement layer as a hazard assessment. Hidden while the picker
          is open so it never sits behind the options. */}
      {!open && countryCount != null && (
        <p className="mt-1.5 max-w-full truncate rounded-md bg-popover/95 px-2 py-1 text-right text-[10px] text-muted-foreground shadow-sm backdrop-blur-sm">
          {t.countrySelector.coverageNoteTemplate.replace("{count}", String(countryCount))}
        </p>
      )}

      {open && (
        <div
          role="radiogroup"
          aria-label={t.countrySelector.controlLabel}
          className="mt-1.5 flex flex-col gap-0.5 rounded-lg border border-border bg-popover/95 p-1.5 text-xs shadow-md backdrop-blur-sm"
        >
          {OPTIONS.map((option) => {
            const selected = option === country;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  onChange(option);
                  setOpen(false);
                }}
                className={`flex min-h-11 items-center rounded-md px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  selected
                    ? "bg-accent font-semibold text-accent-foreground"
                    : "text-foreground hover:bg-accent/50"
                }`}
              >
                {option === "all" ? t.countrySelector.all : t.countrySelector[option]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

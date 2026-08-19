"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Layers } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { MAP_LAYER_IDS, type MapLayerId } from "@/lib/map-layers";

/**
 * Mobile-first layer switcher: a compact collapsible pill (matches
 * Legend.tsx's disclosure pattern), never a permanent panel sitting over
 * the map -- this is what a woreda focal person taps on a phone. Positioned
 * top-left so it never collides with the NavigationControl (top-right);
 * Legend sits bottom-left.
 *
 * z-30 (Legend stays z-10): on a short viewport (phone height, address bar
 * eating into the visible map area) the open 7-item dropdown, which grows
 * downward from the top, can reach far enough to visually overlap Legend's
 * pill at the bottom -- both used to sit at the same z-index, and since
 * Legend is the later sibling in DashboardShell's JSX it painted on top,
 * silently hiding whichever dropdown items fell under it (confirmed live:
 * Rainfall Anomaly and Vegetation Condition were unreachable). Kept
 * unconditionally above Legend, not just while open, so a future reorder
 * in DashboardShell can't quietly reintroduce this. max-h + overflow-y-auto
 * is a second safety net for the same short-viewport case.
 */
export function LayerControl({
  activeLayer,
  onChange,
}: {
  activeLayer: MapLayerId;
  onChange: (layer: MapLayerId) => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <div className="absolute top-3 left-3 z-30 max-w-[min(240px,70vw)]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-11 items-center gap-2 rounded-lg border border-border bg-popover/95 px-3 text-xs font-semibold text-foreground shadow-md backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Layers className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="truncate">{t.mapLayers.layerNames[activeLayer]}</span>
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
        )}
      </button>

      {open && (
        <div
          role="radiogroup"
          aria-label={t.mapLayers.controlLabel}
          className="mt-1.5 flex max-h-[60vh] flex-col gap-0.5 overflow-y-auto rounded-lg border border-border bg-popover/95 p-1.5 text-xs shadow-md backdrop-blur-sm"
        >
          {MAP_LAYER_IDS.map((layer) => {
            const selected = layer === activeLayer;
            return (
              <button
                key={layer}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  onChange(layer);
                  setOpen(false);
                }}
                className={`flex min-h-11 items-center rounded-md px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  selected
                    ? "bg-accent font-semibold text-accent-foreground"
                    : "text-foreground hover:bg-accent/50"
                }`}
              >
                {t.mapLayers.layerNames[layer]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

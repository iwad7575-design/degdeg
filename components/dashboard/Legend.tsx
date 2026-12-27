"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Info } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { formatLongDate } from "@/lib/i18n/formatDate";
import type { ReadingAge } from "@/lib/data-sources/freshness";
import { StaleBadge } from "./StaleBadge";
import { LEVEL_ICONS } from "@/lib/hazard-icons";
import { HAZARD_LEVELS, LEVEL_COLORS } from "@/lib/hazard-levels";
import {
  CDI_CLASS_COLORS,
  CDI_CLASSES,
  CHIRPS_BUCKETS,
  GLOFAS_BUCKETS,
  NDVI_BUCKETS,
  NOT_APPLICABLE_COLOR,
  NO_DATA_COLOR,
  PENDING_FILL_COLOR,
  PENDING_STROKE_COLOR,
  type MapLayerId,
} from "@/lib/map-layers";

/** Per-layer "as of" info -- the most recent period any woreda actually has for that source, computed server-side (app/dashboard/page.tsx) from the same rows the choropleth itself reads. Null when no reading exists anywhere yet. */
export type LayerVintages = {
  chirps: { periodStart: string; periodEnd: string; age: ReadingAge | null } | null;
  ndvi: { periodStart: string; periodEnd: string; status: "interim" | "revised"; age: ReadingAge | null } | null;
  cdi: { dekadStart: string; publishedAt: string | null; age: ReadingAge | null } | null;
  glofas: { validDate: string; forecastIssuedAt: string; age: ReadingAge | null } | null;
};

function Swatch({ color }: { color: string }) {
  return <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: color }} aria-hidden />;
}

/**
 * Collapsible control (defaults closed on every breakpoint -- a compact
 * pill, not a card permanently covering part of the map). Expands in place
 * on tap/click; native disclosure semantics via aria-expanded. Content is
 * entirely driven by `activeLayer` -- swapping the map layer (LayerControl)
 * swaps what's shown here, so a user is never looking at a legend for a
 * different layer than what's actually painted.
 */
export function Legend({ activeLayer, vintages }: { activeLayer: MapLayerId; vintages: LayerVintages }) {
  const { t, lang } = useLanguage();
  const [open, setOpen] = useState(false);

  const isHazardLayer = activeLayer === "risk" || activeLayer === "drought" || activeLayer === "flood";
  const kind = isHazardLayer ? "forecast" : activeLayer === "glofas" ? "forecast" : "observed";
  const kindLabel = kind === "observed" ? t.mapLayers.observedBadge : t.mapLayers.forecastBadge;

  const vintageLine = (() => {
    if (activeLayer === "drought") return t.mapLayers.droughtVintageNote;
    if (activeLayer === "flood") return t.mapLayers.floodVintageNote;
    if (activeLayer === "risk") return t.mapLayers.riskVintageNote;
    if (activeLayer === "rainfall_anomaly") {
      if (!vintages.chirps) return null;
      return t.mapLayers.chirpsVintageTemplate
        .replace("{start}", formatLongDate(vintages.chirps.periodStart, lang))
        .replace("{end}", formatLongDate(vintages.chirps.periodEnd, lang));
    }
    if (activeLayer === "ndvi") {
      if (!vintages.ndvi) return null;
      const statusLabel = vintages.ndvi.status === "interim" ? t.mapLayers.interimLabel : t.mapLayers.revisedLabel;
      return t.mapLayers.ndviVintageTemplate
        .replace("{start}", formatLongDate(vintages.ndvi.periodStart, lang))
        .replace("{end}", formatLongDate(vintages.ndvi.periodEnd, lang))
        .replace("{status}", statusLabel);
    }
    if (activeLayer === "cdi") {
      if (!vintages.cdi) return null;
      return t.mapLayers.cdiVintageTemplate.replace("{start}", formatLongDate(vintages.cdi.dekadStart, lang));
    }
    if (activeLayer === "glofas") {
      if (!vintages.glofas) return null;
      return t.mapLayers.glofasVintageTemplate.replace("{date}", formatLongDate(vintages.glofas.validDate, lang));
    }
    return null;
  })();

  // Outside the disclosure below: an old layer has to say so without a tap.
  const staleBadge = {
    rainfall_anomaly: <StaleBadge sourceId="chirps-rainfall" age={vintages.chirps?.age ?? null} />,
    ndvi: <StaleBadge sourceId="ndvi-eviirs" age={vintages.ndvi?.age ?? null} />,
    cdi: <StaleBadge sourceId="icpac-cdi" age={vintages.cdi?.age ?? null} />,
    glofas: <StaleBadge sourceId="glofas-discharge" age={vintages.glofas?.age ?? null} />,
    risk: null,
    drought: null,
    flood: null,
  }[activeLayer];

  return (
    <div className="absolute bottom-3 left-3 z-10 flex max-w-[min(280px,70vw)] flex-col items-start gap-1.5">
      {staleBadge}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-11 items-center gap-2 rounded-lg border border-border bg-popover/95 px-3 text-xs font-semibold text-foreground shadow-md backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span className="flex gap-0.5" aria-hidden>
          {isHazardLayer
            ? HAZARD_LEVELS.map((level) => <Swatch key={level} color={LEVEL_COLORS[level]} />)
            : legendSwatchPreview(activeLayer).map((color, i) => <Swatch key={i} color={color} />)}
        </span>
        <span className="truncate">{t.mapLayers.layerNames[activeLayer]}</span>
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
        )}
      </button>

      {open && (
        <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto rounded-lg border border-border bg-popover/95 p-3 text-xs shadow-md backdrop-blur-sm">
          <div className="flex items-center gap-1.5">
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                kind === "observed"
                  ? "bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-300"
                  : "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-300"
              }`}
            >
              {kindLabel}
            </span>
          </div>
          {vintageLine && <p className="text-[11px] text-muted-foreground">{vintageLine}</p>}
          {activeLayer === "rainfall_anomaly" && <p className="text-[11px] text-muted-foreground italic">{t.mapLayers.rainPctUnreliableCaption}</p>}
          {activeLayer === "glofas" && <p className="text-[11px] text-muted-foreground italic">{t.mapLayers.glofasInterimCaption}</p>}

          <LegendBody activeLayer={activeLayer} />

          {isHazardLayer && <PendingCodesignLegendEntry />}

          {/* WHO-compatible alert levels describes the four hazard levels
              specifically (low/watch/warning/emergency) -- it doesn't apply
              to a percent-of-normal or multiples-of-average reading, so it
              only renders for the hazard layers, not every EO layer. */}
          {isHazardLayer && (
            <Link
              href="/about/methodology#levels"
              className="mt-1 flex items-center gap-1 border-t border-border pt-2 text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Info className="h-3 w-3 shrink-0" aria-hidden />
              {t.map.legendWhoLink}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

/** The 2-4 colors shown as a compact preview strip on the collapsed pill. */
function legendSwatchPreview(layer: MapLayerId): string[] {
  switch (layer) {
    case "rainfall_anomaly":
      return CHIRPS_BUCKETS.map((b) => b.color);
    case "ndvi":
      return NDVI_BUCKETS.map((b) => b.color);
    case "glofas":
      return GLOFAS_BUCKETS.map((b) => b.color);
    case "cdi":
      return CDI_CLASSES.map((c) => cdiColor(c));
    default:
      return [];
  }
}

function cdiColor(c: (typeof CDI_CLASSES)[number]): string {
  return CDI_CLASS_COLORS[c];
}

function LegendBody({ activeLayer }: { activeLayer: MapLayerId }) {
  const { t } = useLanguage();

  if (activeLayer === "risk" || activeLayer === "drought" || activeLayer === "flood") {
    return (
      <ul className="flex flex-col gap-1.5">
        {HAZARD_LEVELS.map((level) => {
          const Icon = LEVEL_ICONS[level];
          return (
            <li key={level} className="flex items-center gap-2">
              <Swatch color={LEVEL_COLORS[level]} />
              <Icon className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
              <span className="text-foreground">{t.level[level]}</span>
            </li>
          );
        })}
        <li className="flex items-center gap-2">
          <Swatch color={LEVEL_COLORS.none} />
          <LEVEL_ICONS.none className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
          <span className="text-foreground">{t.level.none}</span>
        </li>
      </ul>
    );
  }

  if (activeLayer === "rainfall_anomaly" || activeLayer === "ndvi" || activeLayer === "glofas") {
    const buckets = activeLayer === "rainfall_anomaly" ? CHIRPS_BUCKETS : activeLayer === "ndvi" ? NDVI_BUCKETS : GLOFAS_BUCKETS;
    const labels =
      activeLayer === "rainfall_anomaly"
        ? t.mapLayers.chirpsBucketLabels
        : activeLayer === "ndvi"
          ? t.mapLayers.ndviBucketLabels
          : t.mapLayers.glofasBucketLabels;
    const unit = activeLayer === "rainfall_anomaly" ? t.mapLayers.units.rainfallAnomaly : activeLayer === "ndvi" ? t.mapLayers.units.ndvi : t.mapLayers.units.glofas;
    return (
      <>
        <p className="text-[10px] text-muted-foreground">{unit}</p>
        <ul className="flex flex-col gap-1.5">
          {buckets.map((bucket, i) => (
            <li key={i} className="flex items-center gap-2">
              <Swatch color={bucket.color} />
              <span className="text-foreground">{labels[i]}</span>
            </li>
          ))}
          <li className="flex items-center gap-2">
            <Swatch color={NO_DATA_COLOR} />
            <span className="text-foreground">{t.mapLayers.noUsableData}</span>
          </li>
          <li className="flex items-center gap-2">
            <Swatch color={NOT_APPLICABLE_COLOR} />
            <span className="text-foreground">
              {activeLayer === "rainfall_anomaly" ? t.mapLayers.rainPctIgnoredLabel : t.mapLayers.notApplicable}
            </span>
          </li>
        </ul>
      </>
    );
  }

  // cdi
  return (
    <>
      <p className="text-[10px] text-muted-foreground">{t.mapLayers.units.cdi}</p>
      <ul className="flex flex-col gap-1.5">
        {CDI_CLASSES.map((cls) => (
          <li key={cls} className="flex items-center gap-2">
            <Swatch color={cdiColor(cls)} />
            <span className="text-foreground">{t.mapLayers.cdiClassLabels[cls]}</span>
          </li>
        ))}
        <li className="flex items-center gap-2">
          <Swatch color={NO_DATA_COLOR} />
          <span className="text-foreground">{t.mapLayers.noUsableData}</span>
        </li>
        <li className="flex items-center gap-2">
          <Swatch color={NOT_APPLICABLE_COLOR} />
          <span className="text-foreground">{t.mapLayers.notApplicable}</span>
        </li>
      </ul>
    </>
  );
}

/**
 * Diagonal-hatch swatch, CSS-only -- distinct from the map's own
 * canvas-generated fill-pattern image (HazardMap.tsx's createHatchPattern),
 * but built from the exact same constants (PENDING_FILL_COLOR,
 * PENDING_STROKE_COLOR) plus a white stripe, so this swatch actually matches
 * what a pending_codesign region looks like on the map -- not a
 * stand-alone approximation that can silently drift from it.
 */
/** Exported so the landing page's coverage cards use the identical swatch -- the map legend and the marketing page must agree on what "rules pending" looks like. */
export function HatchSwatch() {
  return (
    <span
      className="h-2.5 w-2.5 shrink-0 rounded-sm border-2"
      style={{
        backgroundColor: PENDING_FILL_COLOR,
        borderColor: PENDING_STROKE_COLOR,
        backgroundImage:
          "repeating-linear-gradient(45deg, rgb(255 255 255 / 0.95) 0, rgb(255 255 255 / 0.95) 1px, transparent 1px, transparent 3px)",
      }}
      aria-hidden
    />
  );
}

/**
 * Shown only on the three rule-driven layers (risk/drought/flood), matching
 * where the slate fill + hatch actually render -- see
 * lib/map-layers.ts's isRuleDrivenLayer. On the measurement layers
 * (rainfall/greenness/CDI/GloFAS) a pending_codesign region is painted on
 * the ordinary scale for that layer, from the same source as every
 * Ethiopian woreda, so there is no distinct swatch to explain and an entry
 * here would wrongly imply its reading is somehow different.
 * See regions.rules_status.
 */
function PendingCodesignLegendEntry() {
  const { t } = useLanguage();
  return (
    <div className="flex items-center gap-2 border-t border-border pt-2 text-xs">
      <HatchSwatch />
      <span className="text-foreground">{t.mapLayers.pendingCodesignLabel}</span>
    </div>
  );
}

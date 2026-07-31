"use client";

import { useEffect, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  NavigationControl,
  LngLatBounds,
  setWorkerUrl,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { LEVEL_COLORS, LEVEL_ICONS, type HazardLevel } from "@/lib/hazard-levels";
import type { SelectedRegion } from "./RegionPanel";

// maplibre-gl locates its own GeoJSON-parsing worker script via
// `import.meta.url` at runtime. When bundled by Next.js's Vercel build, that
// resolves to the build container's absolute filesystem path (e.g.
// "file:///vercel/path0/node_modules/maplibre-gl/dist/maplibre-gl.mjs")
// instead of a real browser URL -- maplibre-gl's own guard then rejects it
// (not http/https) and the worker silently never loads, so every GeoJSON
// source is permanently stuck "not loaded": no error, no idle event, no
// rendered features, ever. Fixed by serving the worker bundle ourselves
// (public/maplibre-gl-worker.mjs, copied from node_modules) and pointing
// maplibre-gl at that known-good URL before constructing any Map. The
// worker's own static import of maplibre-gl-shared.mjs needed the same
// treatment (public/maplibre-gl-shared.mjs) -- both files must stay in
// sync with the installed maplibre-gl version if it's ever upgraded.
setWorkerUrl("/maplibre-gl-worker.mjs");

export type WoredaProperties = {
  region_id: string;
  name_so: string;
  name_en: string;
  /** Parent zone name, for the detail panel's "Woreda, Zone" subtitle. Not shown in the hover tooltip (unchanged: name + hazard levels only). */
  zone_so: string | null;
  zone_en: string | null;
  level: keyof typeof LEVEL_COLORS;
  droughtLevel: HazardLevel | null;
  floodLevel: HazardLevel | null;
};

type WoredaFeatureCollection = GeoJSON.FeatureCollection<
  GeoJSON.Polygon | GeoJSON.MultiPolygon,
  WoredaProperties
>;

type HoverInfo = {
  name: string;
  droughtLevel: HazardLevel | null;
  floodLevel: HazardLevel | null;
  /** Container-relative pixel position, used to position the floating tooltip. */
  x: number;
  y: number;
};

// Real Somali Region bounding box (st_extent over regions where level='region'
// in the production DB) -- used as the initial view so the map opens on the
// region even before the woreda-geometry-driven fitBounds below runs, rather
// than a generic Ethiopia-wide center/zoom guess.
const SOMALI_REGION_BOUNDS: [[number, number], [number, number]] = [
  [39.09, 3.41],
  [47.99, 11.10],
];

function flattenCoords(
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon,
): [number, number][] {
  if (geometry.type === "Polygon") {
    return geometry.coordinates.flat(1) as [number, number][];
  }
  return geometry.coordinates.flat(2) as [number, number][];
}

export function HazardMap({
  data,
  onSelectRegion,
  interactive = true,
}: {
  data: WoredaFeatureCollection;
  onSelectRegion?: (region: SelectedRegion) => void;
  /**
   * false renders a decorative, non-interactive preview (landing page hero):
   * no pan/zoom/rotate, no navigation control, no hover tooltip, no click
   * selection -- just the choropleth. `interactive: false` is a built-in
   * MapLibre Map option that disables every default interaction handler in
   * one place (also drops the canvas's tabindex, so it isn't a phantom
   * keyboard stop) rather than disabling each handler individually.
   */
  interactive?: boolean;
}) {
  const { lang, t } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onSelectRegionRef = useRef(onSelectRegion);
  onSelectRegionRef.current = onSelectRegion;
  const [hover, setHover] = useState<HoverInfo | null>(null);
  // Hover tooltip text needs the current language at the time of the
  // MapLibre event handler's closure, without re-registering the handler
  // (and re-mounting the whole map) every time the user flips the toggle.
  const langRef = useRef(lang);
  langRef.current = lang;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution: "&copy; OpenStreetMap contributors",
          },
        },
        layers: [{ id: "osm", type: "raster", source: "osm" }],
      },
      bounds: SOMALI_REGION_BOUNDS,
      fitBoundsOptions: { padding: 24 },
      attributionControl: { compact: true },
      interactive,
    });
    mapRef.current = map;

    if (interactive) {
      map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    }

    map.on("load", () => {
      map.addSource("woredas", { type: "geojson", data });

      map.addLayer({
        id: "woreda-fill",
        type: "fill",
        source: "woredas",
        paint: {
          "fill-color": [
            "match",
            ["get", "level"],
            "low",
            LEVEL_COLORS.low,
            "watch",
            LEVEL_COLORS.watch,
            "warning",
            LEVEL_COLORS.warning,
            "emergency",
            LEVEL_COLORS.emergency,
            LEVEL_COLORS.none,
          ],
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            0.8,
            0.65,
          ],
        },
      });

      map.addLayer({
        id: "woreda-line",
        type: "line",
        source: "woredas",
        paint: { "line-color": "#3f3f46", "line-width": 1 },
      });

      // Hover-only highlight ring, driven by feature-state -- kept as a
      // separate layer on top rather than modifying woreda-line so the
      // always-visible boundary styling can never regress.
      map.addLayer({
        id: "woreda-hover-outline",
        type: "line",
        source: "woredas",
        paint: {
          "line-color": "#1c7293",
          "line-width": ["case", ["boolean", ["feature-state", "hover"], false], 3, 0],
        },
      });

      const bounds = new LngLatBounds();
      let hasCoords = false;
      for (const feature of data.features) {
        if (!feature.geometry) continue;
        for (const coord of flattenCoords(feature.geometry)) {
          bounds.extend(coord);
          hasCoords = true;
        }
      }
      if (hasCoords) {
        map.fitBounds(bounds, { padding: 24, duration: 0 });
      }

      // Decorative preview (landing hero): the choropleth fill/line layers
      // above already render, but no hover tooltip and no click-to-select --
      // `interactive: false` on the Map itself (above) already strips
      // pan/zoom/rotate, so skipping these listeners too keeps a preview
      // instance from ever touching feature-state or the selection callback.
      if (!interactive) return;

      let hoveredId: string | number | undefined;

      // Hover: name + level(s) tooltip and a highlight outline. Supplementary
      // only -- click (below) stays the one path to the full detail panel,
      // and MapLibre's mouse events simply never fire from touch taps, so
      // this degrades to "no tooltip, click still works" automatically on
      // touch devices rather than needing a separate code path.
      map.on("mousemove", "woreda-fill", (e: MapLayerMouseEvent) => {
        const feature = e.features?.[0];
        if (!feature) return;

        if (hoveredId !== undefined && hoveredId !== feature.id) {
          map.setFeatureState({ source: "woredas", id: hoveredId }, { hover: false });
        }
        hoveredId = feature.id;
        if (hoveredId !== undefined) {
          map.setFeatureState({ source: "woredas", id: hoveredId }, { hover: true });
        }

        const props = feature.properties as WoredaProperties;
        // Clamp so the tooltip (assume ~230x100px budget) stays inside the
        // map container instead of overflowing off-screen near the edges --
        // flips to the opposite side of the cursor when there's no room.
        const rect = containerRef.current?.getBoundingClientRect();
        const TOOLTIP_W = 230;
        const TOOLTIP_H = 100;
        const OFFSET = 14;
        let x = e.point.x + OFFSET;
        let y = e.point.y + OFFSET;
        if (rect) {
          if (x + TOOLTIP_W > rect.width) x = e.point.x - OFFSET - TOOLTIP_W;
          if (y + TOOLTIP_H > rect.height) y = e.point.y - OFFSET - TOOLTIP_H;
        }
        setHover({
          name: langRef.current === "so" ? props.name_so : props.name_en,
          droughtLevel: props.droughtLevel,
          floodLevel: props.floodLevel,
          x,
          y,
        });
        map.getCanvas().style.cursor = "pointer";
      });

      map.on("mouseleave", "woreda-fill", () => {
        if (hoveredId !== undefined) {
          map.setFeatureState({ source: "woredas", id: hoveredId }, { hover: false });
        }
        hoveredId = undefined;
        setHover(null);
        map.getCanvas().style.cursor = "";
      });

      map.on("click", "woreda-fill", (e: MapLayerMouseEvent) => {
        const feature = e.features?.[0];
        if (!feature) return;
        const props = feature.properties as WoredaProperties;
        onSelectRegionRef.current?.({
          id: props.region_id,
          name_so: props.name_so,
          name_en: props.name_en,
          zone_so: props.zone_so,
          zone_en: props.zone_en,
        });
      });
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // Intentionally run once: `data` doesn't change after initial load in
    // this MVP (no live re-fetch loop yet), onSelectRegion/lang are read via
    // refs so the map isn't torn down on every re-render or language toggle,
    // and `interactive` is a fixed prop per call site (dashboard vs. landing
    // preview never toggle it at runtime).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={containerRef} className="relative h-full w-full" aria-hidden={!interactive}>
      {hover && (
        <div
          className="pointer-events-none absolute z-20 flex max-w-56 flex-col gap-1 rounded-lg border border-border bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-lg backdrop-blur-sm"
          style={{ left: hover.x, top: hover.y }}
          role="status"
        >
          <p className="font-heading text-sm font-semibold">{hover.name}</p>
          <HoverLevelRow
            label={t.hazard.drought}
            level={hover.droughtLevel}
            noneLabel={t.level.none}
          />
          <HoverLevelRow
            label={t.hazard.flood}
            level={hover.floodLevel}
            noneLabel={t.level.none}
          />
        </div>
      )}
    </div>
  );
}

function HoverLevelRow({
  label,
  level,
  noneLabel,
}: {
  label: string;
  level: HazardLevel | null;
  noneLabel: string;
}) {
  const { t } = useLanguage();
  if (!level) {
    return (
      <p className="flex items-center gap-1.5 text-muted-foreground">
        <span>{label}:</span>
        <span>{noneLabel}</span>
      </p>
    );
  }
  const Icon = LEVEL_ICONS[level];
  return (
    <p className="flex items-center gap-1.5">
      <span className="text-muted-foreground">{label}:</span>
      <Icon className="h-3 w-3 shrink-0" style={{ color: LEVEL_COLORS[level] }} aria-hidden />
      <span className="font-medium">{t.level[level]}</span>
    </p>
  );
}

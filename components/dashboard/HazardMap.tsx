"use client";

import { useEffect, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  NavigationControl,
  LngLatBounds,
  setWorkerUrl,
  type ExpressionSpecification,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { LEVEL_COLORS, LEVEL_ICONS, type HazardLevel } from "@/lib/hazard-levels";
import {
  buildFillColorExpression,
  buildFillOpacityExpression,
  buildLineColorExpression,
  buildLineWidthExpression,
  formatCdiReading,
  formatGlofasReading,
  formatPercentOfMean,
  formatSignedPercent,
  isRuleDrivenLayer,
  type CdiClass,
  type MapLayerId,
} from "@/lib/map-layers";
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

/** Multi-country demo layer (see supabase/migrations/20260922090000_multi_country_regions.sql). */
export const COUNTRY_IDS = ["ETH", "KEN", "UGA", "ZAF"] as const;
export type CountryIso3 = (typeof COUNTRY_IDS)[number];
export type CountryFilter = "all" | CountryIso3;

export type WoredaProperties = {
  region_id: string;
  name_so: string;
  name_en: string;
  /** Parent zone name, for the detail panel's "Woreda, Zone" subtitle. Not shown in the hover tooltip (unchanged: name + hazard levels only). */
  zone_so: string | null;
  zone_en: string | null;
  countryIso3: CountryIso3;
  /** 'pending_codesign' regions get the neutral hatch overlay + a raw-data-only RegionPanel, never a hazard-level/advisory display. See regions.rules_status. */
  rulesStatus: "operational" | "pending_codesign";
  /** Explicit "ICPAC doesn't cover this region" marker (e.g. South Africa) -- distinct from cdiValue/cdiClass simply being null (no reading yet). See public.source_coverage. */
  cdiCoverage: "source_not_available" | null;
  level: keyof typeof LEVEL_COLORS;
  droughtLevel: HazardLevel | null;
  floodLevel: HazardLevel | null;
  /** Whether a major HydroRIVERS reach intersects this woreda -- gates the GloFAS layer's "not applicable" vs. "no usable data" distinction. */
  isRiverine: boolean;
  chirpsAnomalyPct: number | null;
  chirpsPeriodStart: string | null;
  chirpsPeriodEnd: string | null;
  ndviPctOfMean: number | null;
  ndviPeriodStart: string | null;
  ndviPeriodEnd: string | null;
  ndviStatus: "interim" | "revised" | null;
  /** Explicit "this NDVI product doesn't reach this region" marker (e.g. South Africa -- FEWS NET's current africa/EAST product, see scripts/gis/ingest_ndvi.py) -- distinct from ndviPctOfMean simply being null (no reading yet). See public.source_coverage. */
  ndviCoverage: "source_not_available" | null;
  cdiValue: number | null;
  cdiClass: CdiClass | null;
  cdiDekadStart: string | null;
  /** Null whenever there's no usable reading -- either no row yet, or a plausibility-flagged one excluded the same way interpret.ts excludes it. Never a raw 0 standing in for "no data." */
  glofasDischargeCms: number | null;
  glofasLongTermAvgCms: number | null;
  /** discharge / long-term average, precomputed server-side since MapLibre expressions can't divide two possibly-null properties cleanly. */
  glofasRatio: number | null;
  glofasValidDate: string | null;
};

type WoredaFeatureCollection = GeoJSON.FeatureCollection<
  GeoJSON.Polygon | GeoJSON.MultiPolygon,
  WoredaProperties
>;

type HoverInfo = {
  props: WoredaProperties;
  /** Container-relative pixel position, used to position the floating tooltip. */
  x: number;
  y: number;
};

// Per-country bounding boxes -- ETH is the real Somali Region extent
// (st_extent over regions where level='region' in the production DB,
// unchanged from before the multi-country demo layer). KEN/UGA/ZAF
// recomputed 2026-09-22 from the actual ingested boundary geometry
// (min/max lon/lat across every ring's coordinates, +0.5deg margin --
// same margin convention as scripts/gis's DISTRICT_BBOX_MARGIN_DEG/
// AREA_MARGIN_DEG) -- no longer the earlier rough guesses. Used both for
// the map's initial view and the country selector's fitBounds -- unlike
// the Python ingest scripts' per-district bboxes (which must never combine
// ZAF's two districts into one box, since that would clip a raster/API
// request), a single wide box here is the CORRECT behavior for a map
// camera: ZAF's two demo districts (Vhembe District Municipality, Limpopo,
// on the Zimbabwe border; West Coast District Municipality, Western Cape,
// north of Cape Town) are at opposite ends of the country, so "ZAF" in the
// selector correctly zooms out to fit both rather than picking one -- a
// wide fit there is expected, not a bug, and not special-cased.
const COUNTRY_BOUNDS: Record<CountryIso3, [[number, number], [number, number]]> = {
  ETH: [
    [39.09, 3.41],
    [47.99, 11.10],
  ],
  KEN: [
    [37.93, -3.57],
    [42.06, 1.49],
  ],
  UGA: [
    [33.57, 0.26],
    [34.84, 1.67],
  ],
  ZAF: [
    [17.26, -34.19],
    [32.06, -21.63],
  ],
};

function unionBounds(
  boxes: readonly [[number, number], [number, number]][],
): [[number, number], [number, number]] {
  const bounds = new LngLatBounds();
  for (const [sw, ne] of boxes) {
    bounds.extend(sw);
    bounds.extend(ne);
  }
  return [bounds.getSouthWest().toArray(), bounds.getNorthEast().toArray()] as [
    [number, number],
    [number, number],
  ];
}

const ALL_COUNTRIES_BOUNDS = unionBounds(Object.values(COUNTRY_BOUNDS));

/** Bounds to fit the map camera to for a given country-selector value -- the ONE source of truth both the initial mount and every selector change fit to (see the load handler and the country-switch effect below). */
function boundsForCountry(country: CountryFilter): [[number, number], [number, number]] {
  return country === "all" ? ALL_COUNTRIES_BOUNDS : COUNTRY_BOUNDS[country];
}

/** Comfortable margin so a fitted country/district pair reads as filling the frame rather than touching its edges -- one consistent value everywhere (including "All"'s wide four-country footprint), not tuned per country. */
const FIT_BOUNDS_PADDING = 48;

/** MapLibre filter expression for a country selector value -- null (no filter) for "all". */
function countryFilterExpr(country: CountryFilter): ExpressionSpecification | null {
  return country === "all" ? null : (["==", ["get", "countryIso3"], country] as ExpressionSpecification);
}

/**
 * The two layer groups are deliberately DISJOINT: the woreda-* layers draw
 * every operational region (country-filtered), the pending-* layers draw
 * every pending_codesign region (never country-filtered). Without the
 * !=pending half, a pending region inside the active country filter would be
 * painted twice with the same expression -- two stacked fills at 0.65
 * opacity compose to ~0.88, so on the measurement layers, where the whole
 * point is that these districts look IDENTICAL to an Ethiopian woreda, they
 * would instead read as a visibly deeper shade of the correct color. A
 * no-op for Ethiopia (all 100 woredas are operational), and it keeps
 * exactly one layer group owning each feature, which is also what makes
 * binding the hover/click handlers to both fills unambiguous.
 */
const OPERATIONAL_ONLY: ExpressionSpecification = ["!=", ["get", "rulesStatus"], "pending_codesign"];
const PENDING_ONLY: ExpressionSpecification = ["==", ["get", "rulesStatus"], "pending_codesign"];

/** Filter for the country-filtered woreda-* layers -- always a real array, never null/undefined (see the addLayer note below). */
function woredaLayerFilter(country: CountryFilter): ExpressionSpecification {
  const countryExpr = countryFilterExpr(country);
  return countryExpr
    ? (["all", OPERATIONAL_ONLY, countryExpr] as ExpressionSpecification)
    : OPERATIONAL_ONLY;
}

/** The fill layers that accept hover/click -- one per layer group, so every region is interactive on every view. */
const INTERACTIVE_FILL_LAYERS = ["woreda-fill", "pending-fill"] as const;

/**
 * 8x8 diagonal-stripe pattern, generated at runtime (no static asset
 * needed) for the pending-co-design hatch overlay. Near-white, not the
 * original dark zinc-700 -- against the fill this now sits on
 * (PENDING_FILL_COLOR, a medium-toned slate), a light stripe reads clearly;
 * a dark-on-medium-dark stripe (the original color, tuned for the old pale
 * LEVEL_COLORS.none fill) would not have.
 */
function createHatchPattern(): ImageData {
  const size = 8;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, size);
  ctx.lineTo(size, 0);
  ctx.stroke();
  return ctx.getImageData(0, 0, size, size);
}

/**
 * TEMPORARY -- remove once the "the six non-ETH districts don't render"
 * report is confirmed fixed. Three rounds of headless-browser checks have
 * reported these districts rendering while the actual user sees nothing on
 * screen, so the headless browser is not a trustworthy source of truth
 * here. This prints the ground truth from the user's OWN browser (active
 * country filter, which woreda/pending layers actually made it into the
 * style, what the source really holds, and whether each non-ETH district
 * is genuinely in the rendered frame) for him to read off and paste back.
 */
function logMapDiagnostics(
  map: MapLibreMap,
  country: CountryFilter,
  data: WoredaFeatureCollection,
  phase: "load" | "country-change",
): void {
  try {
    const layerIds = (map.getStyle()?.layers ?? [])
      .map((layer) => layer.id)
      .filter((id) => id.includes("woreda") || id.includes("pending"));

    const featuresByCountry: Record<string, number> = {};
    for (const feature of data.features) {
      const iso3 = feature.properties.countryIso3;
      featuresByCountry[iso3] = (featuresByCountry[iso3] ?? 0) + 1;
    }

    // One query across every woreda/pending layer, then match by
    // region_id -- cheaper and less error-prone than a per-region query,
    // and it also tells us WHICH layer a feature came back from.
    const renderedLayersByRegion = new Map<string, string[]>();
    let queryError: string | null = null;
    try {
      for (const feature of map.queryRenderedFeatures({ layers: layerIds })) {
        const regionId = feature.properties?.region_id as string | undefined;
        if (!regionId) continue;
        const layers = renderedLayersByRegion.get(regionId) ?? [];
        if (feature.layer?.id && !layers.includes(feature.layer.id)) layers.push(feature.layer.id);
        renderedLayersByRegion.set(regionId, layers);
      }
    } catch (error) {
      queryError = error instanceof Error ? error.message : String(error);
    }

    const viewport = map.getBounds();
    const nonEthRegions = data.features
      .filter((feature) => feature.properties.countryIso3 !== "ETH")
      .map((feature) => {
        const rings =
          feature.geometry.type === "Polygon"
            ? feature.geometry.coordinates
            : feature.geometry.coordinates.flat(1);
        let west = Infinity;
        let south = Infinity;
        let east = -Infinity;
        let north = -Infinity;
        for (const ring of rings) {
          for (const [lng, lat] of ring as [number, number][]) {
            if (lng < west) west = lng;
            if (lng > east) east = lng;
            if (lat < south) south = lat;
            if (lat > north) north = lat;
          }
        }
        const renderedIn = renderedLayersByRegion.get(feature.properties.region_id) ?? [];
        return {
          name: feature.properties.name_en,
          country: feature.properties.countryIso3,
          rulesStatus: feature.properties.rulesStatus,
          queryRenderedFeatures: renderedIn.length > 0,
          renderedInLayers: renderedIn,
          // Separates "the layer isn't painting it" from the far more
          // mundane "it's simply off-screen at this camera position."
          bboxIntersectsViewport:
            east >= viewport.getWest() &&
            west <= viewport.getEast() &&
            north >= viewport.getSouth() &&
            south <= viewport.getNorth(),
          bbox: [
            Number(west.toFixed(3)),
            Number(south.toFixed(3)),
            Number(east.toFixed(3)),
            Number(north.toFixed(3)),
          ],
        };
      });

    console.info(
      "[degdeg-map-diagnostics] " +
        JSON.stringify(
          {
            phase,
            country,
            countryFilter: countryFilterExpr(country),
            layerIds,
            featuresInSourceByCountry: featuresByCountry,
            totalFeaturesInSource: data.features.length,
            zoom: Number(map.getZoom().toFixed(2)),
            viewport: [
              Number(viewport.getWest().toFixed(3)),
              Number(viewport.getSouth().toFixed(3)),
              Number(viewport.getEast().toFixed(3)),
              Number(viewport.getNorth().toFixed(3)),
            ],
            queryError,
            nonEthRegions,
          },
          null,
          2,
        ),
    );
  } catch (error) {
    console.info("[degdeg-map-diagnostics] failed: " + String(error));
  }
}

export function HazardMap({
  data,
  onSelectRegion,
  interactive = true,
  activeLayer = "risk",
  country = "all",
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
  /** Which of the seven choropleth layers is currently selected (LayerControl). Defaults to "risk" for the landing-page preview, which never renders a LayerControl. */
  activeLayer?: MapLayerId;
  /** Country selector's current value (CountrySelector). Defaults to "all" -- every loaded region, no filter. Filters the existing MapLibre source/layers client-side and refits bounds; never re-fetches `data` (see the country-switch effect below). */
  country?: CountryFilter;
}) {
  const { lang } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapLoadedRef = useRef(false);
  const onSelectRegionRef = useRef(onSelectRegion);
  onSelectRegionRef.current = onSelectRegion;
  const [hover, setHover] = useState<HoverInfo | null>(null);
  // Hover tooltip text needs the current language at the time of the
  // MapLibre event handler's closure, without re-registering the handler
  // (and re-mounting the whole map) every time the user flips the toggle.
  const langRef = useRef(lang);
  langRef.current = lang;
  // Read at initial layer-creation time only (the mount effect below is
  // intentionally run-once); subsequent changes are applied by the
  // setPaintProperty effect further down, not by re-running this ref.
  const activeLayerRef = useRef(activeLayer);
  activeLayerRef.current = activeLayer;
  // Same idea as activeLayerRef -- read once for the initial layer filter,
  // subsequent changes applied by the country-switch effect below.
  const countryRef = useRef(country);
  countryRef.current = country;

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
      // Framed on the initial `country` value (not always ALL_COUNTRIES_BOUNDS)
      // so the very first paint, before "load" fires, already matches the
      // default view -- no flash of the wrong bounds. countryRef, not the
      // `country` prop directly, for the same reason activeLayerRef is used
      // below: this effect intentionally runs once, reading the value as of
      // mount.
      bounds: boundsForCountry(countryRef.current),
      fitBoundsOptions: { padding: FIT_BOUNDS_PADDING },
      attributionControl: { compact: true },
      interactive,
    });
    mapRef.current = map;

    if (interactive) {
      map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    }

    map.on("load", () => {
      map.addSource("woredas", { type: "geojson", data });

      const initialLayer = activeLayerRef.current;

      // Both groups' `filter` is always a real array. addLayer's style-spec
      // validation requires the `filter` key, if present AT ALL, to be a
      // valid array -- an ABSENT key is fine, but a PRESENT key holding
      // `undefined` is not. `filter: countryFilterExpr(...) ?? undefined`
      // (a bug this has already shipped once) always sets the key, so on any
      // mount with country "all" -- e.g. LandingPage.tsx's decorative
      // preview, which passes no `country` prop -- MapLibre threw "array
      // expected, undefined found" and never added the layer at all,
      // silently painting nothing with no visible error. woredaLayerFilter
      // and PENDING_ONLY both return arrays unconditionally, so that
      // failure mode is now structurally impossible rather than guarded
      // against.
      map.addLayer({
        id: "woreda-fill",
        type: "fill",
        source: "woredas",
        filter: woredaLayerFilter(countryRef.current),
        paint: {
          "fill-color": buildFillColorExpression(initialLayer),
          "fill-opacity": buildFillOpacityExpression(initialLayer),
        },
      });

      map.addLayer({
        id: "woreda-line",
        type: "line",
        source: "woredas",
        filter: woredaLayerFilter(countryRef.current),
        paint: {
          "line-color": buildLineColorExpression(initialLayer),
          "line-width": buildLineWidthExpression(initialLayer),
        },
      });

      // Hover-only highlight ring, driven by feature-state -- kept as a
      // separate layer on top rather than modifying woreda-line so the
      // always-visible boundary styling can never regress.
      map.addLayer({
        id: "woreda-hover-outline",
        type: "line",
        source: "woredas",
        filter: woredaLayerFilter(countryRef.current),
        paint: {
          "line-color": "#1c7293",
          "line-width": ["case", ["boolean", ["feature-state", "hover"], false], 3, 0],
        },
      });

      // Regions pending national co-design get their OWN fill/line/hover/
      // hatch layers, carrying NO country filter -- only the rulesStatus
      // match. They therefore render on every view, including when Ethiopia
      // is selected, so the four-country footprint is always visible and
      // their render path cannot be broken by a country-filter bug again
      // (it has been, twice). Six polygons cost nothing.
      //
      // pending-fill uses the SAME buildFillColorExpression/
      // buildFillOpacityExpression as woreda-fill, which is what makes
      // these districts identical to an Ethiopian woreda on the
      // measurement layers (CHIRPS/NDVI/CDI/GloFAS -- same source, same
      // scale, same palette, same legend) while still rendering slate at
      // PENDING_FILL_OPACITY on the three rule-driven layers, where they
      // genuinely have no hazard level. That split lives entirely in
      // lib/map-layers.ts (see isRuleDrivenLayer) -- this file just applies
      // the same expressions to both groups.
      map.addLayer({
        id: "pending-fill",
        type: "fill",
        source: "woredas",
        filter: PENDING_ONLY,
        paint: {
          "fill-color": buildFillColorExpression(initialLayer),
          "fill-opacity": buildFillOpacityExpression(initialLayer),
        },
      });

      // Hatch: part of the "no hazard level here" treatment, so it is
      // visible ONLY on the rule-driven layers. On a measurement layer it
      // would actively lie -- these districts have a real reading there, and
      // hatching it would mark real data as absent. 0.7 with a near-white
      // stripe (createHatchPattern) so the pattern stays legible over
      // PENDING_FILL_COLOR's medium-toned slate.
      map.addImage("pending-hatch", createHatchPattern());
      map.addLayer({
        id: "pending-hatch-overlay",
        type: "fill",
        source: "woredas",
        filter: PENDING_ONLY,
        layout: { visibility: isRuleDrivenLayer(initialLayer) ? "visible" : "none" },
        paint: { "fill-pattern": "pending-hatch", "fill-opacity": 0.7 },
      });

      // Stroke above both fills -- the outline is what makes a small
      // district read as deliberate at low zoom.
      map.addLayer({
        id: "pending-line",
        type: "line",
        source: "woredas",
        filter: PENDING_ONLY,
        paint: {
          "line-color": buildLineColorExpression(initialLayer),
          "line-width": buildLineWidthExpression(initialLayer),
        },
      });

      // The pending group's own hover ring. woreda-hover-outline can't
      // serve these -- it's country-filtered, so on the Ethiopia view it
      // holds none of them, and hover highlight would silently stop working
      // exactly where these districts are most visible.
      map.addLayer({
        id: "pending-hover-outline",
        type: "line",
        source: "woredas",
        filter: PENDING_ONLY,
        paint: {
          "line-color": "#1c7293",
          "line-width": ["case", ["boolean", ["feature-state", "hover"], false], 3, 0],
        },
      });

      // Redundant with the constructor's own `bounds` option above in the
      // common case, but this is the actual source of truth for "the map is
      // correctly framed on load" -- instant (no fly-animation) since this
      // is the initial view, not a user-driven change.
      map.fitBounds(boundsForCountry(countryRef.current), { padding: FIT_BOUNDS_PADDING, duration: 0 });

      // TEMPORARY diagnostics -- see logMapDiagnostics. Logged on "idle"
      // rather than inline so queryRenderedFeatures reflects a settled
      // camera and finished tiles, not a mid-fit frame.
      map.once("idle", () => logMapDiagnostics(map, countryRef.current, data, "load"));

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
      //
      // Registered once per INTERACTIVE_FILL_LAYERS entry (woreda-fill AND
      // pending-fill) rather than on woreda-fill alone: the two layer groups
      // are disjoint, so a region belongs to exactly one of them and every
      // region -- including the six pending districts, on every country
      // view -- gets identical hover and click behavior. Binding only
      // woreda-fill is why the pending districts were inert.
      const onMouseMove = (e: MapLayerMouseEvent) => {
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
        // Clamp so the tooltip (assume ~230x130px budget) stays inside the
        // map container instead of overflowing off-screen near the edges --
        // flips to the opposite side of the cursor when there's no room.
        const rect = containerRef.current?.getBoundingClientRect();
        const TOOLTIP_W = 230;
        const TOOLTIP_H = 130;
        const OFFSET = 14;
        let x = e.point.x + OFFSET;
        let y = e.point.y + OFFSET;
        if (rect) {
          if (x + TOOLTIP_W > rect.width) x = e.point.x - OFFSET - TOOLTIP_W;
          if (y + TOOLTIP_H > rect.height) y = e.point.y - OFFSET - TOOLTIP_H;
        }
        setHover({ props, x, y });
        map.getCanvas().style.cursor = "pointer";
      };

      const onMouseLeave = () => {
        if (hoveredId !== undefined) {
          map.setFeatureState({ source: "woredas", id: hoveredId }, { hover: false });
        }
        hoveredId = undefined;
        setHover(null);
        map.getCanvas().style.cursor = "";
      };

      // Identical payload for both groups -- these values all live on the
      // feature's own properties, so a pending district opens RegionPanel's
      // pending branch (the note, the persisted Open-Meteo forecast with its
      // "as of" timestamp, and the raw CHIRPS/NDVI/CDI/GloFAS readings) with
      // no special-casing here and no extra fetch.
      const onClick = (e: MapLayerMouseEvent) => {
        const feature = e.features?.[0];
        if (!feature) return;
        const props = feature.properties as WoredaProperties;
        onSelectRegionRef.current?.({
          id: props.region_id,
          name_so: props.name_so,
          name_en: props.name_en,
          zone_so: props.zone_so,
          zone_en: props.zone_en,
          countryIso3: props.countryIso3,
          rulesStatus: props.rulesStatus,
          // Raw layer values, already computed server-side (app/dashboard/page.tsx)
          // and present on every feature -- threaded straight through so a
          // pending_codesign region's RegionPanel can show them without a
          // separate client fetch (they'd otherwise have no hazard_states/
          // health_risks rows to derive a display from at all).
          chirpsAnomalyPct: props.chirpsAnomalyPct,
          ndviPctOfMean: props.ndviPctOfMean,
          ndviCoverage: props.ndviCoverage,
          cdiValue: props.cdiValue,
          cdiClass: props.cdiClass,
          cdiCoverage: props.cdiCoverage,
          isRiverine: props.isRiverine,
          glofasDischargeCms: props.glofasDischargeCms,
          glofasRatio: props.glofasRatio,
        });
      };

      for (const layerId of INTERACTIVE_FILL_LAYERS) {
        map.on("mousemove", layerId, onMouseMove);
        map.on("mouseleave", layerId, onMouseLeave);
        map.on("click", layerId, onClick);
      }

      mapLoadedRef.current = true;
    });

    return () => {
      mapLoadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
    // Intentionally run once: `data` doesn't change after initial load in
    // this MVP (no live re-fetch loop yet), onSelectRegion/lang are read via
    // refs so the map isn't torn down on every re-render or language toggle,
    // and `interactive` is a fixed prop per call site (dashboard vs. landing
    // preview never toggle it at runtime). activeLayer's own changes are
    // applied by the setPaintProperty effect below, not by re-running this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swaps the choropleth's fill-color/fill-opacity paint properties in
  // place when the active layer changes -- no source/layer re-add, since
  // every layer's data already lives on each feature's properties from
  // initial load. fill-opacity now varies by layer too (buildFillOpacityExpression):
  // pending_codesign regions dim on the three hazard-ramp layers, same
  // opacity as everyone else on the EO layers -- see that function's doc
  // comment.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;

    // Both fill layers take the SAME expressions -- that identity is what
    // guarantees a pending district and an Ethiopian woreda are painted
    // alike on the measurement layers.
    for (const layerId of INTERACTIVE_FILL_LAYERS) {
      map.setPaintProperty(layerId, "fill-color", buildFillColorExpression(activeLayer));
      map.setPaintProperty(layerId, "fill-opacity", buildFillOpacityExpression(activeLayer));
    }

    // The slate stroke and the hatch are the "pending, no hazard level"
    // treatment, so they follow the layer: present on risk/drought/flood,
    // gone on rainfall/greenness/CDI/GloFAS, where hatching real readings
    // would misrepresent them as missing.
    for (const layerId of ["woreda-line", "pending-line"] as const) {
      map.setPaintProperty(layerId, "line-color", buildLineColorExpression(activeLayer));
      map.setPaintProperty(layerId, "line-width", buildLineWidthExpression(activeLayer));
    }
    map.setLayoutProperty(
      "pending-hatch-overlay",
      "visibility",
      isRuleDrivenLayer(activeLayer) ? "visible" : "none",
    );
  }, [activeLayer]);

  // Country selector: filters the already-loaded source/layers in place
  // (setFilter, no re-fetch -- see countryFilterExpr above) and refits
  // bounds via the same boundsForCountry the initial-load fit above uses --
  // one source of truth, not two. Animated (default duration, no `duration:
  // 0`) since this is a deliberate user-driven change, unlike the instant
  // initial-load fit -- flying between countries reads as a real transition.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;

    // Only the woreda-* layers are country-filtered. The pending-* layers
    // are deliberately never filtered by country -- see their addLayer calls
    // above -- so nothing here touches them.
    const filter = woredaLayerFilter(country);
    map.setFilter("woreda-fill", filter);
    map.setFilter("woreda-line", filter);
    map.setFilter("woreda-hover-outline", filter);

    map.fitBounds(boundsForCountry(country), { padding: FIT_BOUNDS_PADDING });

    // TEMPORARY diagnostics -- see logMapDiagnostics.
    map.once("idle", () => logMapDiagnostics(map, country, data, "country-change"));
  }, [country, data]);

  return (
    <div ref={containerRef} className="relative h-full w-full" aria-hidden={!interactive}>
      {hover && (
        <div
          className="pointer-events-none absolute z-20 flex max-w-56 flex-col gap-1 rounded-lg border border-border bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-lg backdrop-blur-sm"
          style={{ left: hover.x, top: hover.y }}
          role="status"
        >
          <p className="font-heading text-sm font-semibold">
            {lang === "so" ? hover.props.name_so : hover.props.name_en}
          </p>
          <HoverBody props={hover.props} activeLayer={activeLayer} />
        </div>
      )}
    </div>
  );
}

/**
 * risk/drought/flood keep the original drought+flood level display
 * unchanged; every EO layer instead shows that layer's own reading (with
 * unit) plus its vintage, so hovering always answers "what does THIS layer
 * say about THIS woreda, as of when" -- never just repeats the hazard
 * levels regardless of which layer is on screen.
 */
function HoverBody({ props, activeLayer }: { props: WoredaProperties; activeLayer: MapLayerId }) {
  const { t } = useLanguage();

  if (activeLayer === "risk" || activeLayer === "drought" || activeLayer === "flood") {
    return (
      <>
        <HoverLevelRow label={t.hazard.drought} level={props.droughtLevel} noneLabel={t.level.none} />
        <HoverLevelRow label={t.hazard.flood} level={props.floodLevel} noneLabel={t.level.none} />
      </>
    );
  }

  if (activeLayer === "rainfall_anomaly") {
    const status = formatSignedPercent(props.chirpsAnomalyPct);
    if (status.kind !== "value") return <p className="text-muted-foreground">{t.mapLayers.noUsableData}</p>;
    return (
      <p>
        {status.text}
        {t.mapLayers.unitsShort.rainfallAnomaly}
      </p>
    );
  }

  if (activeLayer === "ndvi") {
    const status = formatPercentOfMean(props.ndviPctOfMean, props.ndviCoverage);
    if (status.kind === "not_applicable") {
      return <p className="text-muted-foreground">{t.mapLayers.notApplicable}</p>;
    }
    if (status.kind !== "value") return <p className="text-muted-foreground">{t.mapLayers.noUsableData}</p>;
    return (
      <p>
        {status.text}
        {t.mapLayers.unitsShort.ndvi}
      </p>
    );
  }

  if (activeLayer === "cdi") {
    const status = formatCdiReading(props.cdiValue, props.cdiClass, props.cdiCoverage);
    if (status.kind === "not_applicable") {
      return <p className="text-muted-foreground">{t.mapLayers.notApplicable}</p>;
    }
    if (status.kind !== "value") return <p className="text-muted-foreground">{t.mapLayers.noUsableData}</p>;
    return (
      <p>
        {t.mapLayers.cdiClassLabels[status.cdiClass]} ({status.text})
      </p>
    );
  }

  // glofas
  const status = formatGlofasReading(props.isRiverine, props.glofasDischargeCms, props.glofasRatio);
  if (status.kind === "not_applicable") {
    return <p className="text-muted-foreground">{t.mapLayers.notApplicable}</p>;
  }
  if (status.kind === "no_data") {
    return <p className="text-muted-foreground">{t.mapLayers.noUsableData}</p>;
  }
  return <p>{status.text}</p>;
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

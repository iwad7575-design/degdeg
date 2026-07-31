"use client";

import { useEffect, useRef } from "react";
import {
  Map as MapLibreMap,
  NavigationControl,
  LngLatBounds,
  setWorkerUrl,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { LEVEL_COLORS } from "@/lib/hazard-levels";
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
// maplibre-gl at that known-good URL before constructing any Map.
setWorkerUrl("/maplibre-gl-worker.mjs");

export type WoredaProperties = {
  region_id: string;
  name_so: string;
  name_en: string;
  level: keyof typeof LEVEL_COLORS;
};

type WoredaFeatureCollection = GeoJSON.FeatureCollection<
  GeoJSON.Polygon | GeoJSON.MultiPolygon,
  WoredaProperties
>;

// Real Somali Region bounding box (st_extent over regions where level='region'
// in the production DB) -- used as the initial view so the map opens on the
// region even before the woreda-geometry-driven fitBounds below runs, rather
// than a generic Ethiopia-wide center/zoom guess.
const SOMALI_REGION_BOUNDS: [[number, number], [number, number]] = [
  [39.09, 3.41],
  [47.99, 11.10],
];

// TEMPORARY diagnostic for the "no colored markers" investigation. Logs to
// the browser console AND posts to /api/debug/hazard-map so the data is
// visible server-side via `vercel logs` without needing devtools access.
// Remove alongside app/api/debug/hazard-map/route.ts once resolved.
function debugLog(stage: string, payload: unknown) {
  console.log("[HazardMap]", stage, payload);
  fetch("/api/debug/hazard-map", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ stage, payload, ts: Date.now() }),
  }).catch(() => {});
}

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
}: {
  data: WoredaFeatureCollection;
  onSelectRegion: (region: SelectedRegion) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onSelectRegionRef = useRef(onSelectRegion);
  onSelectRegionRef.current = onSelectRegion;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    debugLog("props_received", {
      featureCount: data.features.length,
      firstFeatureProperties: data.features[0]?.properties ?? null,
      firstFeatureHasGeometry: !!data.features[0]?.geometry,
    });

    const containerRect = containerRef.current.getBoundingClientRect();
    debugLog("container_size_before_construct", {
      width: containerRect.width,
      height: containerRect.height,
    });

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
    });
    mapRef.current = map;

    map.on("error", (e) => {
      debugLog("map_error_event", {
        message: e?.error?.message ?? String(e),
      });
    });

    debugLog("map_constructed", {
      isStyleLoaded: map.isStyleLoaded(),
      boundsAfterConstruct: map.getBounds().toArray(),
      zoomAfterConstruct: map.getZoom(),
      centerAfterConstruct: map.getCenter().toArray(),
      canvasSize: { width: map.getCanvas().width, height: map.getCanvas().height },
    });

    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    map.on("load", () => {
      debugLog("load_event_fired", {
        featureCountAtLoad: data.features.length,
        isStyleLoaded: map.isStyleLoaded(),
        boundsAtLoad: map.getBounds().toArray(),
        zoomAtLoad: map.getZoom(),
      });

      try {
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
            "fill-opacity": 0.65,
          },
        });

        map.addLayer({
          id: "woreda-line",
          type: "line",
          source: "woredas",
          paint: { "line-color": "#3f3f46", "line-width": 1 },
        });

        debugLog("after_add_source_and_layers", {
          sourceExists: !!map.getSource("woredas"),
          fillLayerExists: !!map.getLayer("woreda-fill"),
          lineLayerExists: !!map.getLayer("woreda-line"),
          renderedFillFeatures: map.queryRenderedFeatures(undefined, {
            layers: ["woreda-fill"],
          }).length,
          sourceFeaturesInView: map.querySourceFeatures("woredas").length,
        });
      } catch (err) {
        debugLog("add_source_or_layer_threw", {
          message: err instanceof Error ? err.message : String(err),
        });
      }

      // GeoJSON sources parse asynchronously (off-thread) -- the counts
      // logged immediately above can read 0 purely from timing, before
      // parsing finishes. These two checks confirm the *settled* state.
      map.once("idle", () => {
        debugLog("idle_after_add", {
          renderedFillFeatures: map.queryRenderedFeatures(undefined, {
            layers: ["woreda-fill"],
          }).length,
          sourceFeaturesInView: map.querySourceFeatures("woredas").length,
          sourceLoaded: map.isSourceLoaded("woredas"),
        });
      });
      setTimeout(() => {
        debugLog("settled_after_2s", {
          renderedFillFeatures: map.queryRenderedFeatures(undefined, {
            layers: ["woreda-fill"],
          }).length,
          sourceFeaturesInView: map.querySourceFeatures("woredas").length,
          sourceLoaded: map.isSourceLoaded("woredas"),
        });
      }, 2000);

      const bounds = new LngLatBounds();
      let hasCoords = false;
      for (const feature of data.features) {
        if (!feature.geometry) continue;
        for (const coord of flattenCoords(feature.geometry)) {
          bounds.extend(coord);
          hasCoords = true;
        }
      }
      debugLog("computed_data_driven_bounds", {
        hasCoords,
        computedBounds: hasCoords ? bounds.toArray() : null,
      });
      if (hasCoords) {
        map.fitBounds(bounds, { padding: 24, duration: 0 });
      }
      debugLog("bounds_after_fitBounds_call", {
        boundsNow: map.getBounds().toArray(),
        zoomNow: map.getZoom(),
      });

      map.on("click", "woreda-fill", (e: MapLayerMouseEvent) => {
        const feature = e.features?.[0];
        if (!feature) return;
        const props = feature.properties as WoredaProperties;
        onSelectRegionRef.current({
          id: props.region_id,
          name_so: props.name_so,
          name_en: props.name_en,
        });
      });

      map.on("mouseenter", "woreda-fill", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "woreda-fill", () => {
        map.getCanvas().style.cursor = "";
      });
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // Intentionally run once: `data` doesn't change after initial load in
    // this MVP (no live re-fetch loop yet), and onSelectRegion is read via
    // a ref so the map isn't torn down on every re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={containerRef} className="h-full w-full" />;
}

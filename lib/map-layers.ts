import type { ExpressionSpecification } from "maplibre-gl";
import { LEVEL_COLORS } from "./hazard-levels";

/**
 * The seven selectable map choropleth layers (Section N, Phases 5-6). "risk"
 * is the pre-existing combined hazard view and stays the default -- the six
 * EO layers are new, each rendering data that previously only ever appeared
 * as text in RegionPanel.tsx.
 */
export const MAP_LAYER_IDS = [
  "risk",
  "drought",
  "flood",
  "rainfall_anomaly",
  "ndvi",
  "cdi",
  "glofas",
] as const;
export type MapLayerId = (typeof MAP_LAYER_IDS)[number];

/** Whether a layer's underlying data is a real-time observation or a forecast -- shown explicitly per Phase 7, never left for the user to guess. */
export const LAYER_KIND: Record<MapLayerId, "observed" | "forecast"> = {
  risk: "forecast",
  drought: "forecast",
  flood: "forecast",
  rainfall_anomaly: "observed",
  ndvi: "observed",
  cdi: "observed",
  glofas: "forecast",
};

/** Only glofas is restricted to riverine woredas -- every other layer applies to all 100. */
export const RIVERINE_ONLY_LAYERS: ReadonlySet<MapLayerId> = new Set(["glofas"]);

export const CDI_CLASSES = ["none", "watch", "warning", "alert", "partial_recovery", "full_recovery"] as const;
export type CdiClass = (typeof CDI_CLASSES)[number];

/**
 * "No usable data" (a value exists in principle for this woreda but is
 * missing or was excluded, e.g. a GloFAS plausibility-flagged reading) vs
 * "not applicable" (this woreda structurally never has this data, e.g.
 * GloFAS on a non-riverine woreda) must never render as if either were a
 * real low value, and must be distinguishable from each other too.
 *
 * NOT_APPLICABLE was originally a pale zinc-100 -- visual QA found it
 * nearly indistinguishable from both the palest GloFAS blue bucket
 * (#b7d3f6) and the light OSM basemap showing through. Fixed by moving it
 * to a different HUE FAMILY entirely (warm stone, not cool zinc) at a
 * clearly darker/more present step than NO_DATA, rather than another pale
 * fill -- the two are now separated by both hue and lightness, not a
 * shade of the same gray a color-blind reader (or a glance) could conflate.
 */
export const NO_DATA_COLOR = "#a1a1aa"; // zinc-400 -- cool gray, "present but withheld"
export const NOT_APPLICABLE_COLOR = "#78716c"; // stone-500 -- warm gray, deliberately darker and a different hue family than NO_DATA and every blue bucket

/**
 * pending_codesign regions on the risk/drought/flood layers -- deliberately
 * NOT LEVEL_COLORS.none (that pale zinc reads as "assessed, no active
 * hazard," a real and different state from "never assessed because rules
 * aren't live here yet," and against the OSM basemap at normal opacity it
 * was confirmed to be functionally invisible -- see the pixel-sampled
 * incident this replaces: rgb(223,221,222) fill on rgb(242,239,233)
 * basemap, indistinguishable at a glance). Slate, a hue family LEVEL_COLORS
 * never uses (teal/gold/orange/red), so it can never be misread as a point
 * on the hazard ramp. Paired with PENDING_STROKE_COLOR and a raised-contrast
 * hatch overlay -- see HazardMap.tsx.
 */
export const PENDING_FILL_COLOR = "#64748b"; // slate-500
export const PENDING_FILL_OPACITY = 0.45;
export const PENDING_STROKE_COLOR = "#334155"; // slate-700
export const PENDING_STROKE_WIDTH = 2;

type Bucket = { upTo: number; color: string };

/**
 * Diverging brown->gray->blue, 5 buckets. Colors chosen for the domain (dry
 * = brown, wet = blue) and checked with the dataviz skill's CVD validator
 * (scripts/validate_palette.js) rather than eyeballed -- the categorical
 * checks (lightness band/chroma floor) fail by design for a diverging ramp
 * (documented as expected in the skill's own color-formula.md) since the
 * neutral midpoint is deliberately light; the CVD-separation and
 * normal-vision-floor checks passed. The contrast WARN on the pale midpoint
 * is mitigated by the legend always pairing every swatch with a visible
 * text label (never color alone).
 */
export const CHIRPS_BUCKETS: readonly Bucket[] = [
  { upTo: -50, color: "#92400e" },
  { upTo: -20, color: "#d97706" },
  { upTo: 20, color: "#e5e7eb" },
  { upTo: 50, color: "#38bdf8" },
  { upTo: Infinity, color: "#0369a1" },
];

/** Diverging brown->gray->green, 5 buckets -- same validation approach as CHIRPS above. */
export const NDVI_BUCKETS: readonly Bucket[] = [
  { upTo: 70, color: "#92400e" },
  { upTo: 90, color: "#d97706" },
  { upTo: 110, color: "#e5e7eb" },
  { upTo: 130, color: "#4ade80" },
  { upTo: Infinity, color: "#15803d" },
];

/** Sequential single-hue blue, reusing the dataviz skill's validated default sequential ramp steps (150/300/450/600/700) directly rather than picking new hexes. */
export const GLOFAS_BUCKETS: readonly Bucket[] = [
  { upTo: 0.5, color: "#b7d3f6" },
  { upTo: 1, color: "#6da7ec" },
  { upTo: 2, color: "#2a78d6" },
  { upTo: 5, color: "#184f95" },
  { upTo: Infinity, color: "#0d366b" },
];

/**
 * Two-family ordinal palette: violet ramp for ongoing-drought severity
 * (none -> alert), a separate emerald ramp for the two recovery states --
 * deliberately distinct hue families from LEVEL_COLORS so a CDI reading is
 * never visually confused with a drought/flood hazard-level reading.
 * Re-validated after the first candidate's "none" (pale violet) proved too
 * close to "partial_recovery" (pale green) -- ΔE 5.7 CVD, below floor; the
 * plain-gray "none" used here clears the normal-vision floor (15.1) with
 * CVD separation only reaching the 6-8 warn band, which the skill's own
 * docs say is legal given a secondary channel -- satisfied here by the
 * legend always showing a visible text label beside every swatch.
 */
export const CDI_CLASS_COLORS: Record<CdiClass, string> = {
  none: "#e5e7eb",
  watch: "#c4b5fd",
  warning: "#8b5cf6",
  alert: "#5b21b6",
  partial_recovery: "#6ee7b7",
  full_recovery: "#059669",
};

function stepExpression(getExpr: ExpressionSpecification, buckets: readonly Bucket[]): ExpressionSpecification {
  const stops: unknown[] = [];
  for (let i = 0; i < buckets.length - 1; i++) {
    stops.push(buckets[i].upTo, buckets[i + 1].color);
  }
  return ["step", getExpr, buckets[0].color, ...stops] as ExpressionSpecification;
}

function nullGuarded(prop: string, buckets: readonly Bucket[]): ExpressionSpecification {
  return ["case", ["==", ["get", prop], null], NO_DATA_COLOR, stepExpression(["get", prop], buckets)] as ExpressionSpecification;
}

/**
 * pending_codesign is checked FIRST, before the level match -- a
 * pending_codesign region's `level` is always "none" (it never gets a
 * hazard_states row), and that would otherwise fall into
 * LEVEL_COLORS.none, indistinguishable from an operational region that
 * genuinely has no active hazard right now. Those are different states and
 * must never share a color.
 */
function levelExpression(prop: string): ExpressionSpecification {
  return [
    "case",
    ["==", ["get", "rulesStatus"], "pending_codesign"],
    PENDING_FILL_COLOR,
    [
      "match",
      ["get", prop],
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
  ] as ExpressionSpecification;
}

const HAZARD_RAMP_LAYERS: ReadonlySet<MapLayerId> = new Set(["risk", "drought", "flood"]);

/**
 * Whether a layer's color comes from the RULE PIPELINE (hazard_states /
 * health_risks, via interpret/anticipate) rather than from a measured
 * reading. This is the one distinction that decides how a pending_codesign
 * region is drawn anywhere in the app:
 *
 *   - Rule-driven layer (risk/drought/flood): the region genuinely has no
 *     value, because rules are deliberately never evaluated outside
 *     Ethiopia (see regions.rules_status and the server-side gate in
 *     app/api/ingest/forecast/route.ts). It gets the slate fill, the hatch
 *     overlay and the slate stroke, and the legend carries the matching
 *     "rules pending" entry.
 *   - Measurement-driven layer (rainfall_anomaly/ndvi/cdi/glofas): the
 *     exact same satellite/model reading exists for it as for any Ethiopian
 *     woreda -- same source, same product, same zonal-statistics pipeline in
 *     scripts/gis -- so it is painted on the identical scale and palette and
 *     must be visually INDISTINGUISHABLE from an Ethiopian woreda. No slate,
 *     no hatch, no legend entry. Where a source structurally doesn't reach a
 *     region (ICPAC/CDI over South Africa), the existing
 *     NOT_APPLICABLE_COLOR coverage guard in buildFillColorExpression
 *     handles it -- that stays, and is not a "pending" treatment.
 */
export function isRuleDrivenLayer(layer: MapLayerId): boolean {
  return HAZARD_RAMP_LAYERS.has(layer);
}

/** The ordinary region boundary, unchanged from before the multi-country layer. */
const BOUNDARY_LINE_COLOR = "#3f3f46"; // zinc-700
const BOUNDARY_LINE_WIDTH = 1;

/**
 * Boundary stroke, layer-aware for the same reason buildFillColorExpression
 * is (see isRuleDrivenLayer): the heavier slate stroke is part of the
 * "pending, no hazard level here" treatment, so it applies only on the
 * rule-driven layers. On a measurement layer a pending region's boundary is
 * drawn exactly like every other region's.
 */
export function buildLineColorExpression(layer: MapLayerId): ExpressionSpecification {
  return [
    "case",
    ["==", ["get", "rulesStatus"], "pending_codesign"],
    isRuleDrivenLayer(layer) ? PENDING_STROKE_COLOR : BOUNDARY_LINE_COLOR,
    BOUNDARY_LINE_COLOR,
  ] as ExpressionSpecification;
}

export function buildLineWidthExpression(layer: MapLayerId): ExpressionSpecification {
  return [
    "case",
    ["==", ["get", "rulesStatus"], "pending_codesign"],
    isRuleDrivenLayer(layer) ? PENDING_STROKE_WIDTH : BOUNDARY_LINE_WIDTH,
    BOUNDARY_LINE_WIDTH,
  ] as ExpressionSpecification;
}

/**
 * fill-opacity companion to buildFillColorExpression -- only the three
 * hazard-ramp layers dim a pending_codesign region to PENDING_FILL_OPACITY
 * (matching levelExpression's color override above). The EO layers
 * (rainfall_anomaly/ndvi/cdi/glofas) show these regions' real ingested
 * readings -- e.g. CHIRPS/NDVI genuinely have data for every demo
 * region -- at the same opacity as everyone else; only the hazard-level
 * colors are ever ambiguous with "pending," so only those get dimmed.
 */
export function buildFillOpacityExpression(layer: MapLayerId, hazardLevelsMissing = false): ExpressionSpecification {
  const hoverCase: ExpressionSpecification = [
    "case",
    ["boolean", ["feature-state", "hover"], false],
    0.8,
    0.65,
  ];
  if (!HAZARD_RAMP_LAYERS.has(layer)) return hoverCase;
  return [
    "case",
    ["==", ["get", "rulesStatus"], "pending_codesign"],
    PENDING_FILL_OPACITY,
    // Levels failed to load: leave districts unfilled. The gray for "none"
    // would claim we looked and found nothing.
    ...(hazardLevelsMissing ? [0] : [["boolean", ["feature-state", "hover"], false], 0.8, 0.65]),
  ] as unknown as ExpressionSpecification;
}

// ---------------------------------------------------------------------------
// Reading formatters -- pure functions, deliberately independent of React/
// MapLibre so they're unit-testable without a DOM/WebGL harness (this repo's
// vitest config runs in a plain "node" environment, no jsdom/RTL). Every
// caller (HazardMap.tsx's hover tooltip today) MUST go through one of these
// rather than calling .toFixed() on a raw property directly.
//
// Real bug this exists to close: a woreda with no usable reading for a
// layer reaches the browser as `null` in the server-rendered GeoJSON, but
// MapLibre re-encodes a GeoJSON source into vector tiles internally for
// rendering (see the id-collision comment in app/dashboard/page.tsx for the
// same transport mechanism biting a different field) -- a `null` property
// value queried back off a rendered feature (map.on("mousemove"/"click"))
// is not guaranteed to round-trip as JS `null`; it can come back
// `undefined` instead. Code that only guarded `=== null` (as this file's
// own MapLibre *expressions* correctly do -- ["get", prop] normalizes
// missing-vs-null to null at the expression-evaluation layer, a different
// code path from reading feature.properties as a plain JS object) let
// `undefined` slip through to an unguarded .toFixed() call, crashing the
// whole page (confirmed live: clicking a grey GloFAS woreda threw
// "Cannot read properties of undefined (reading 'toFixed')"). Every
// formatter below therefore checks with `typeof x === "number"` (a
// positive check that is false for both null AND undefined) rather than a
// negative `!== undefined` or `=== null` check against a specific one.
// ---------------------------------------------------------------------------

export type LayerReadingStatus = { kind: "value"; text: string } | { kind: "no_data" } | { kind: "not_applicable" };

function isRealNumber(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}

/** CHIRPS rainfall anomaly / any signed percent-deviation reading. */
export function formatSignedPercent(pct: unknown): LayerReadingStatus {
  if (!isRealNumber(pct)) return { kind: "no_data" };
  const sign = pct >= 0 ? "+" : "";
  return { kind: "value", text: `${sign}${pct.toFixed(0)}` };
}

/**
 * NDVI percent-of-mean. `coverage` is checked first, same ordering as
 * formatCdiReading below -- FEWS NET's current africa/EAST eVIIRS product
 * (scripts/gis/ingest_ndvi.py) does not reach South Africa (verified
 * empirically, see that script's NDVI_EAST_COVERED_COUNTRIES comment),
 * which is a different fact than "no reading yet."
 */
export function formatPercentOfMean(
  pct: unknown,
  coverage?: "source_not_available" | null,
): LayerReadingStatus | { kind: "not_applicable" } {
  if (coverage === "source_not_available") return { kind: "not_applicable" };
  if (!isRealNumber(pct)) return { kind: "no_data" };
  return { kind: "value", text: pct.toFixed(0) };
}

/**
 * ICPAC CDI: needs both a numeric value and a known class to be usable.
 * `coverage` is checked first, same "structural exclusion beats missing
 * value" ordering as formatGlofasReading's isRiverine check below -- ICPAC
 * doesn't cover South Africa at all (see regions.rules_status migration's
 * source_coverage table), which is a different fact than "no reading yet."
 */
export function formatCdiReading(
  value: unknown,
  cdiClass: unknown,
  coverage?: "source_not_available" | null,
): { kind: "value"; cdiClass: CdiClass; text: string } | { kind: "no_data" } | { kind: "not_applicable" } {
  if (coverage === "source_not_available") return { kind: "not_applicable" };
  if (!isRealNumber(value) || typeof cdiClass !== "string" || !(CDI_CLASSES as readonly string[]).includes(cdiClass)) {
    return { kind: "no_data" };
  }
  // Rounded, not raw: the stored value is a zonal MEAN over the region's
  // pixels, so it arrives as a long float (a live reading of
  // 1.7123667492193388 rendered verbatim in the region panel before this).
  // One decimal is well inside the underlying 0-14 index's real precision.
  return { kind: "value", cdiClass: cdiClass as CdiClass, text: `${value.toFixed(1)}/14` };
}

/** GloFAS discharge: riverine-gated (non-riverine is structurally "not applicable", checked first), then null-guarded. */
export function formatGlofasReading(
  isRiverine: unknown,
  dischargeCms: unknown,
  ratio: unknown,
): LayerReadingStatus {
  if (isRiverine !== true) return { kind: "not_applicable" };
  if (!isRealNumber(dischargeCms)) return { kind: "no_data" };
  const ratioText = isRealNumber(ratio) ? ` (${ratio.toFixed(1)}×)` : "";
  return { kind: "value", text: `${dischargeCms.toFixed(1)} m³/s${ratioText}` };
}

/**
 * The single source of truth for how each layer paints the choropleth.
 * "risk"/"drought"/"flood" reuse the existing four hazard-level colors
 * unchanged, per explicit instruction. Every EO layer null-guards to
 * NO_DATA_COLOR before bucketing; glofas additionally guards non-riverine
 * woredas to NOT_APPLICABLE_COLOR first, and ndvi/cdi guard a source's
 * structural non-coverage of a region (source_coverage table) to
 * NOT_APPLICABLE_COLOR first, same idea, different gate.
 */
export function buildFillColorExpression(layer: MapLayerId): ExpressionSpecification {
  switch (layer) {
    case "risk":
      return levelExpression("level");
    case "drought":
      return levelExpression("droughtLevel");
    case "flood":
      return levelExpression("floodLevel");
    case "rainfall_anomaly":
      return [
        "case",
        ["==", ["get", "chirpsPctUse"], "ignored"],
        NOT_APPLICABLE_COLOR,
        nullGuarded("chirpsAnomalyPct", CHIRPS_BUCKETS),
      ] as ExpressionSpecification;
    case "ndvi":
      return [
        "case",
        ["==", ["get", "ndviCoverage"], "source_not_available"],
        NOT_APPLICABLE_COLOR,
        nullGuarded("ndviPctOfMean", NDVI_BUCKETS),
      ] as ExpressionSpecification;
    case "cdi": {
      const pairs = Object.entries(CDI_CLASS_COLORS).flat();
      return [
        "case",
        ["==", ["get", "cdiCoverage"], "source_not_available"],
        NOT_APPLICABLE_COLOR,
        ["match", ["get", "cdiClass"], ...pairs, NO_DATA_COLOR] as unknown as ExpressionSpecification,
      ] as ExpressionSpecification;
    }
    case "glofas":
      return [
        "case",
        ["==", ["get", "isRiverine"], false],
        NOT_APPLICABLE_COLOR,
        ["==", ["get", "glofasRatio"], null],
        NO_DATA_COLOR,
        stepExpression(["get", "glofasRatio"], GLOFAS_BUCKETS),
      ] as ExpressionSpecification;
  }
}

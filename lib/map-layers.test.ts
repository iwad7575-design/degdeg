import { describe, expect, it } from "vitest";
import {
  PENDING_FILL_OPACITY,
  buildFillOpacityExpression,
  formatCdiReading,
  formatGlofasReading,
  formatPercentOfMean,
  formatSignedPercent,
} from "./map-layers";

// Regression coverage for the real crash this session: a woreda with no
// usable reading for a layer reached the browser as `null`, but MapLibre's
// internal GeoJSON->vector-tile round-trip for a rendered feature's
// properties doesn't guarantee `null` survives as JS `null` -- it can come
// back `undefined`. Every formatter is tested against BOTH null and
// undefined (and a couple of other non-number shapes) to make sure neither
// ever reaches a bare .toFixed() call.
describe("map layer reading formatters", () => {
  describe("formatSignedPercent (rainfall anomaly, NDVI hover uses formatPercentOfMean separately)", () => {
    it("returns no_data for null", () => {
      expect(formatSignedPercent(null)).toEqual({ kind: "no_data" });
    });
    it("returns no_data for undefined", () => {
      expect(formatSignedPercent(undefined)).toEqual({ kind: "no_data" });
    });
    it("returns no_data for NaN", () => {
      expect(formatSignedPercent(NaN)).toEqual({ kind: "no_data" });
    });
    it("returns no_data for a non-number type (e.g. a stray string)", () => {
      expect(formatSignedPercent("18")).toEqual({ kind: "no_data" });
    });
    it("formats a real positive value with a + sign", () => {
      expect(formatSignedPercent(18.4)).toEqual({ kind: "value", text: "+18" });
    });
    it("formats a real negative value without a double sign", () => {
      expect(formatSignedPercent(-63.2)).toEqual({ kind: "value", text: "-63" });
    });
    it("formats exactly zero as positive (not no_data)", () => {
      expect(formatSignedPercent(0)).toEqual({ kind: "value", text: "+0" });
    });
  });

  describe("formatPercentOfMean (NDVI)", () => {
    it("returns no_data for null", () => {
      expect(formatPercentOfMean(null)).toEqual({ kind: "no_data" });
    });
    it("returns no_data for undefined", () => {
      expect(formatPercentOfMean(undefined)).toEqual({ kind: "no_data" });
    });
    it("formats a real value", () => {
      expect(formatPercentOfMean(77.5)).toEqual({ kind: "value", text: "78" });
    });
  });

  describe("formatCdiReading (ICPAC CDI)", () => {
    it("returns no_data when value is null", () => {
      expect(formatCdiReading(null, "watch")).toEqual({ kind: "no_data" });
    });
    it("returns no_data when value is undefined", () => {
      expect(formatCdiReading(undefined, "watch")).toEqual({ kind: "no_data" });
    });
    it("returns no_data when class is null even if value is a number", () => {
      expect(formatCdiReading(8, null)).toEqual({ kind: "no_data" });
    });
    it("returns no_data when class is undefined even if value is a number", () => {
      expect(formatCdiReading(8, undefined)).toEqual({ kind: "no_data" });
    });
    it("returns no_data for an unrecognized class string", () => {
      expect(formatCdiReading(8, "not-a-real-class")).toEqual({ kind: "no_data" });
    });
    it("formats a real reading", () => {
      expect(formatCdiReading(8, "warning")).toEqual({ kind: "value", cdiClass: "warning", text: "8.0/14" });
    });

    it("rounds a zonal-mean float to one decimal rather than printing it raw", () => {
      expect(formatCdiReading(1.7123667492193388, "watch")).toEqual({
        kind: "value",
        cdiClass: "watch",
        text: "1.7/14",
      });
    });
  });

  describe("formatGlofasReading (GloFAS discharge)", () => {
    it("returns not_applicable for a non-riverine woreda regardless of other fields", () => {
      expect(formatGlofasReading(false, 12.3, 1.2)).toEqual({ kind: "not_applicable" });
    });
    it("returns not_applicable when isRiverine is null (never treated as riverine)", () => {
      expect(formatGlofasReading(null, 12.3, 1.2)).toEqual({ kind: "not_applicable" });
    });
    it("returns not_applicable when isRiverine is undefined", () => {
      expect(formatGlofasReading(undefined, 12.3, 1.2)).toEqual({ kind: "not_applicable" });
    });
    it("returns no_data for a riverine woreda with a null discharge (plausibility-flagged or missing)", () => {
      expect(formatGlofasReading(true, null, null)).toEqual({ kind: "no_data" });
    });
    it("returns no_data for a riverine woreda with an undefined discharge", () => {
      expect(formatGlofasReading(true, undefined, undefined)).toEqual({ kind: "no_data" });
    });
    it("formats a real discharge with a ratio", () => {
      expect(formatGlofasReading(true, 419.8, 2.18)).toEqual({ kind: "value", text: "419.8 m³/s (2.2×)" });
    });
    it("formats a real discharge with no ratio (no long-term average) without crashing", () => {
      expect(formatGlofasReading(true, 419.8, null)).toEqual({ kind: "value", text: "419.8 m³/s" });
    });
    it("formats exactly zero discharge as a real value (not no_data)", () => {
      expect(formatGlofasReading(true, 0, 0)).toEqual({ kind: "value", text: "0.0 m³/s (0.0×)" });
    });
  });
});

describe("buildFillOpacityExpression when hazard levels failed to load", () => {
  it("leaves operational districts unfilled on the hazard layers only", () => {
    for (const layer of ["risk", "drought", "flood"] as const) {
      expect(buildFillOpacityExpression(layer, true)).toEqual([
        "case",
        ["==", ["get", "rulesStatus"], "pending_codesign"],
        PENDING_FILL_OPACITY,
        0,
      ]);
    }
    expect(buildFillOpacityExpression("rainfall_anomaly", true)).toEqual(buildFillOpacityExpression("rainfall_anomaly"));
  });
});

import "server-only";
import { fromArrayBuffer } from "geotiff";
import { createAdminClient } from "../supabase/admin";
import type { DataSource, DataSourceFetchResult, NormalizedSignal, RegionInput } from "./types";

const HDX_DATASET_BASE = "https://data.humdata.org/api/3/action/package_show";
const CDI_DATASET_PREFIX = "igad-region-dekadal-combined-drought-indicator-cdi-";
const USER_AGENT = "Degdeg/1.0 (climate-health early warning; +https://www.degdegai.com)";

export type CdiClass = "none" | "watch" | "warning" | "alert" | "partial_recovery" | "full_recovery";

/** EADW-CDI-Factsheet classification: 0=none, 1-3=watch, 4-6=warning, 7-10=alert, 11-12=partial_recovery, 13-14=full_recovery. */
export function cdiValueToClass(value: number): CdiClass {
  if (value <= 0) return "none";
  if (value <= 3) return "watch";
  if (value <= 6) return "warning";
  if (value <= 10) return "alert";
  if (value <= 12) return "partial_recovery";
  return "full_recovery";
}

/**
 * Parses "eadw-cdi-data-2026-06-01.tif" into its dekad's [start, end] dates.
 * Each month has exactly 3 dekads by convention: day 1-10, 11-20, and 21 to
 * the last day of the month (docs/data-sources.md / the EADW factsheet).
 */
export function parseDekadFromFilename(filename: string): { dekadStart: string; dekadEnd: string } | null {
  const match = filename.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const [, yearStr, monthStr, dayStr] = match;
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  let dekadEnd: Date;
  if (day === 1) {
    dekadEnd = new Date(Date.UTC(year, month - 1, 10));
  } else if (day === 11) {
    dekadEnd = new Date(Date.UTC(year, month - 1, 20));
  } else {
    dekadEnd = new Date(Date.UTC(year, month, 0)); // day 0 of next month = last day of this month
  }

  return { dekadStart: `${yearStr}-${monthStr}-${dayStr}`, dekadEnd: dekadEnd.toISOString().slice(0, 10) };
}

type HdxResource = {
  name: string;
  format: string;
  url: string;
  download_url?: string;
  last_modified: string;
};

/** Fetches CKAN package metadata for one calendar year's dekadal CDI dataset -- HDX splits the CDI into one dataset per year. Returns null if that year's dataset doesn't exist (yet). */
async function fetchHdxPackage(year: number): Promise<{ resources: HdxResource[] } | null> {
  const response = await fetch(`${HDX_DATASET_BASE}?id=${CDI_DATASET_PREFIX}${year}`, {
    headers: { "User-Agent": USER_AGENT },
  });
  if (!response.ok) {
    throw new Error(`HDX package_show failed (${response.status}) for year ${year}`);
  }
  const body = (await response.json()) as { success: boolean; result?: { resources: HdxResource[] } };
  return body.success && body.result ? { resources: body.result.resources } : null;
}

/**
 * The most recently published dekad resource. Checks last year's dataset
 * too, not just the current one -- HDX's per-year dataset split means early
 * January can still need last year's file until the new year's first
 * resource is uploaded (observed real-world publish lag runs 3-13 weeks,
 * so "early January" can extend well into the year -- see
 * docs/data-sources.md).
 */
async function findLatestResource(): Promise<HdxResource | null> {
  const now = new Date();
  const thisYear = await fetchHdxPackage(now.getUTCFullYear());
  const candidates = [...(thisYear?.resources ?? [])];
  if (candidates.length === 0) {
    const lastYear = await fetchHdxPackage(now.getUTCFullYear() - 1);
    candidates.push(...(lastYear?.resources ?? []));
  }
  if (candidates.length === 0) return null;

  // Filenames are date-sortable: eadw-cdi-data-YYYY-MM-DD.tif.
  candidates.sort((a, b) => (a.name < b.name ? 1 : -1));
  return candidates[0];
}

/**
 * Downloads and parses one dekad's CDI GeoTIFF, sampling every given
 * region's centroid. ~82MB per file (the whole Greater Horn of Africa at
 * 0.01deg resolution, confirmed by direct download+parse) -- this is why it
 * runs once/day in its own route (app/api/ingest/icpac), not once per
 * woreda inside the main per-zone ingest loop.
 */
async function sampleCdiForRegions(resource: HdxResource, regions: RegionInput[]): Promise<Map<string, number>> {
  const downloadUrl = resource.download_url ?? resource.url;
  const response = await fetch(downloadUrl, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) {
    throw new Error(`Failed to download ICPAC CDI raster (${response.status}): ${downloadUrl}`);
  }

  const tiff = await fromArrayBuffer(await response.arrayBuffer());
  const image = await tiff.getImage();
  const [originX, originY] = image.getOrigin();
  const [resX, resY] = image.getResolution();

  const values = new Map<string, number>();
  for (const region of regions) {
    const px = Math.floor((region.lon - originX) / resX);
    const py = Math.floor((region.lat - originY) / resY);
    const data = await image.readRasters({ window: [px, py, px + 1, py + 1] });
    const value = (data[0] as unknown as ArrayLike<number>)[0];
    if (!Number.isNaN(value)) {
      values.set(region.region_id, value);
    }
  }
  return values;
}

export type IcpacIngestResult =
  | { status: "skipped_unchanged"; dekadStart: string }
  | { status: "ingested"; dekadStart: string; regionsUpdated: number }
  | { status: "no_data_available" };

type IcpacIngestionRunLog = {
  checked_at: string;
  resource_filename: string | null;
  dekad_start: string | null;
  outcome: "ingested" | "skipped_unchanged" | "no_data_available" | "error";
  regions_updated: number | null;
  error: string | null;
};

/**
 * The daily cron's actual work (app/api/ingest/icpac/route.ts calls this).
 * Idempotent by dekad: if the latest available resource's dekad is already
 * cached for at least as many regions as requested, this is a no-op --
 * satisfies "don't re-ingest unchanged dekadal values as if they were new
 * daily observations" without needing to inspect file contents/hashes.
 *
 * Every invocation writes one icpac_ingestion_runs row regardless of
 * outcome -- a no-op skip otherwise leaves zero trace in the DB, making it
 * impossible to tell "checked today, still the same dekad" apart from "the
 * cron hasn't run since the last real ingest" (see
 * 20260810120000_icpac_ingestion_observability.sql).
 */
export async function ingestIcpacCdi(regions: RegionInput[]): Promise<IcpacIngestResult> {
  const supabase = createAdminClient();
  const checkedAt = new Date().toISOString();

  async function logRun(log: Omit<IcpacIngestionRunLog, "checked_at">): Promise<void> {
    await supabase.from("icpac_ingestion_runs").insert({ checked_at: checkedAt, ...log });
  }

  // Tracked outside the try block so a failure partway through (e.g. the
  // raster download or the upsert) can still log which resource/dekad it
  // was attempting, instead of logging an error row with both null.
  let resolvedResource: string | null = null;
  let resolvedDekadStart: string | null = null;

  try {
    const resource = await findLatestResource();
    if (!resource) {
      await logRun({ resource_filename: null, dekad_start: null, outcome: "no_data_available", regions_updated: null, error: null });
      return { status: "no_data_available" };
    }

    resolvedResource = resource.name;

    const dekad = parseDekadFromFilename(resource.name);
    if (!dekad) {
      throw new Error(`Could not parse dekad from ICPAC resource filename: ${resource.name}`);
    }
    resolvedDekadStart = dekad.dekadStart;

    const { count } = await supabase
      .from("icpac_cdi_readings")
      .select("id", { count: "exact", head: true })
      .eq("dekad_start", dekad.dekadStart);

    if ((count ?? 0) >= regions.length) {
      // Still checked today -- bump last_checked_at on the existing cached
      // rows so "we checked and nothing was new" stays distinguishable from
      // "we never checked" (fetched_at is never touched by this no-op path).
      await supabase
        .from("icpac_cdi_readings")
        .update({ last_checked_at: checkedAt })
        .eq("dekad_start", dekad.dekadStart);
      await logRun({
        resource_filename: resource.name,
        dekad_start: dekad.dekadStart,
        outcome: "skipped_unchanged",
        regions_updated: null,
        error: null,
      });
      return { status: "skipped_unchanged", dekadStart: dekad.dekadStart };
    }

    const valuesByRegion = await sampleCdiForRegions(resource, regions);
    if (valuesByRegion.size === 0) {
      await logRun({
        resource_filename: resource.name,
        dekad_start: dekad.dekadStart,
        outcome: "no_data_available",
        regions_updated: null,
        error: null,
      });
      return { status: "no_data_available" };
    }

    const rows = Array.from(valuesByRegion.entries()).map(([region_id, cdi_value]) => ({
      region_id,
      dekad_start: dekad.dekadStart,
      dekad_end: dekad.dekadEnd,
      cdi_value,
      cdi_class: cdiValueToClass(cdi_value),
      source_file: resource.name,
      published_at: resource.last_modified,
      last_checked_at: checkedAt,
    }));

    const { error } = await supabase.from("icpac_cdi_readings").upsert(rows, { onConflict: "region_id,dekad_start" });
    if (error) {
      throw new Error(`Failed to upsert icpac_cdi_readings: ${error.message}`);
    }

    await logRun({
      resource_filename: resource.name,
      dekad_start: dekad.dekadStart,
      outcome: "ingested",
      regions_updated: rows.length,
      error: null,
    });
    return { status: "ingested", dekadStart: dekad.dekadStart, regionsUpdated: rows.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await logRun({
      resource_filename: resolvedResource,
      dekad_start: resolvedDekadStart,
      outcome: "error",
      regions_updated: null,
      error: message,
    });
    throw err;
  }
}

const ICPAC_ATTRIBUTION =
  "ICPAC (IGAD Climate Prediction and Applications Centre) — Combined Drought Indicator, CC BY 4.0";

type CdiReadingRow = {
  region_id: string;
  dekad_start: string;
  dekad_end: string;
  cdi_value: number;
  cdi_class: string;
  published_at: string | null;
  fetched_at: string;
  source_file: string;
};

/**
 * The DataSource used by the main per-woreda ingest flow -- a fast cache
 * read only. Never downloads or parses the raster itself (see
 * ingestIcpacCdi above, run separately by app/api/ingest/icpac on its own
 * daily cron) -- calling this once per woreda, 11x/day across zone runs,
 * must stay cheap.
 */
export const icpacSource: DataSource = {
  id: "icpac-cdi",
  displayName: ICPAC_ATTRIBUTION,
  async fetchSignals(regions: RegionInput[]): Promise<DataSourceFetchResult> {
    const supabase = createAdminClient();
    const regionIds = regions.map((r) => r.region_id);

    const { data, error } = await supabase
      .from("icpac_cdi_readings")
      .select("region_id, dekad_start, dekad_end, cdi_value, cdi_class, published_at, fetched_at, source_file")
      .in("region_id", regionIds)
      .order("dekad_start", { ascending: false });

    if (error) {
      throw new Error(`Failed to read icpac_cdi_readings: ${error.message}`);
    }

    const latestByRegion = new Map<string, CdiReadingRow>();
    for (const row of (data ?? []) as CdiReadingRow[]) {
      if (!latestByRegion.has(row.region_id)) {
        latestByRegion.set(row.region_id, row);
      }
    }

    const signals: NormalizedSignal[] = [];
    const warnings: string[] = [];
    for (const region of regions) {
      const row = latestByRegion.get(region.region_id);
      if (!row) {
        warnings.push(`No cached CDI reading for region ${region.region_id} yet`);
        continue;
      }
      signals.push({
        sourceId: "icpac-cdi",
        variable: "combined_drought_indicator",
        value: row.cdi_class,
        unit: "cdi-class",
        periodStart: row.dekad_start,
        periodEnd: row.dekad_end,
        spatialRef: { regionId: region.region_id, lat: region.lat, lon: region.lon },
        attribution: ICPAC_ATTRIBUTION,
        publishedAt: row.published_at ?? undefined,
        fetchedAt: row.fetched_at,
        raw: { cdi_value: row.cdi_value, source_file: row.source_file },
      });
    }

    return { signals, warnings: warnings.length > 0 ? warnings : undefined };
  },
};

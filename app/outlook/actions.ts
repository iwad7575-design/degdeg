"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { countHeldWarnings } from "@/lib/heldAssessments";
import { AI_MODEL } from "@/lib/ai/client";
import { HAZARD_LEVELS, LEVEL_SEVERITY, isActionApplicableAtLevel, maxLevel, type HazardLevel } from "@/lib/hazard-levels";
import { CHIRPS_BUCKETS, NDVI_BUCKETS } from "@/lib/map-layers";
import { methodChangesInWindow } from "@/lib/ai/grounding-method-changes";
import { readingAge, type CachedSourceId } from "@/lib/data-sources/freshness";
import { RAINFALL_COLUMNS, rainfallReading, type RainfallRow } from "@/lib/data-sources/rainfallNormal";
import {
  generateWeeklyOutlook,
  type GenerateOutlookInput,
  type OutlookActionFact,
  type OutlookAnomalyShift,
  type OutlookDataVintageFact,
  type OutlookHealthRiskFact,
  type OutlookLevelChange,
  type OutlookLevelCount,
  type OutlookLang,
  type OutlookOutput,
  type OutlookWoredaSummary,
} from "@/lib/ai/outlook";

const REPORTING_WINDOW_DAYS = 7;
// How far highest-risk selection reaches down the severity ladder if
// nothing is elevated -- and the hard cap either way, so the bulletin
// stays a bulletin, not a full 100-row table (that's what the dashboard
// map is for).
const MAX_HIGHEST_RISK_WOREDAS = 15;
// Lookback window for finding "the level a week ago" -- well past the
// 7-day cutoff purely so the query doesn't scan the whole table; daily
// ingestion means the real answer is always found well inside this.
const LEVEL_CHANGE_LOOKBACK_DAYS = 60;

export type WeeklyOutlookRow = {
  id: string;
  period_start: string;
  period_end: string;
  content: OutlookOutput;
  facts: GenerateOutlookInput;
  generated_by: string;
  approved_by: string | null;
  approved_by_name: string | null;
  published_at: string | null;
  created_at: string;
};

type RegionRow = { id: string; name_so: string; name_en: string; parent_id: string | null };
type ZoneRow = { id: string; name_en: string };
type LatestHazardRow = { region_id: string; hazard: "drought" | "flood"; level: HazardLevel; confidence: string | null };
type HistoricalHazardRow = { region_id: string; hazard: "drought" | "flood"; level: HazardLevel; created_at: string };
type LatestHealthRiskRow = {
  region_id: string;
  disease: string;
  risk_level: HazardLevel;
  window_start: string;
  window_end: string;
  rationale: string;
  cited_rule_codes: string[];
};
type NdviRow = { region_id: string; period_start: string; period_end: string; pct_of_mean: number | null; status: "interim" | "revised" };
type CdiRow = { region_id: string; dekad_start: string; dekad_end: string };
type GlofasRow = { region_id: string; valid_date: string; forecast_issued_at: string };

function chirpsBucketLabel(pct: number): string {
  const idx = CHIRPS_BUCKETS.findIndex((b) => pct < b.upTo);
  return ["severe deficit", "below normal", "near normal", "above normal", "much above normal"][idx === -1 ? 4 : idx];
}
function ndviBucketLabel(pct: number): string {
  const idx = NDVI_BUCKETS.findIndex((b) => pct < b.upTo);
  return ["much below normal", "below normal", "near normal", "above normal", "much above normal"][idx === -1 ? 4 : idx];
}

/** Where little rain is normal the bucket jumps on a fraction of a millimetre, so it is no shift to report. */
function reliableRainfallPct(row: RainfallRow): number | null {
  const reading = rainfallReading(row);
  return reading.pctUse === "reliable" ? reading.anomalyPct : null;
}

/** Most recent row per region_id from a list already ordered newest-first. */
function latestByRegion<T extends { region_id: string }>(rows: T[]): Map<string, T> {
  const map = new Map<string, T>();
  for (const row of rows) {
    if (!map.has(row.region_id)) map.set(row.region_id, row);
  }
  return map;
}
/** Second-most-recent row per region_id (for a since-last-period comparison), from a list already ordered newest-first. */
function secondByRegion<T extends { region_id: string }>(rows: T[]): Map<string, T> {
  const seen = new Set<string>();
  const map = new Map<string, T>();
  for (const row of rows) {
    if (!seen.has(row.region_id)) {
      seen.add(row.region_id);
      continue;
    }
    if (!map.has(row.region_id)) map.set(row.region_id, row);
  }
  return map;
}

function maxByDate<T>(rows: T[], keyOf: (row: T) => string): T | null {
  let best: T | null = null;
  for (const row of rows) {
    if (!best || keyOf(row) > keyOf(best)) best = row;
  }
  return best;
}

/**
 * Section K, item 2: computed entirely from stored history, never asked of
 * the model. hazard_states is append-only, so "the level a week ago" is a
 * real historical fact -- the most recent CONFIRMED row that already
 * existed at the cutoff, compared against the current confirmed level.
 */
async function computeLevelChanges(
  admin: ReturnType<typeof createAdminClient>,
  currentByRegionHazard: Map<string, LatestHazardRow>,
  cutoffDate: Date,
  regionName: (id: string) => string,
): Promise<OutlookLevelChange[]> {
  const lookbackIso = new Date(cutoffDate.getTime() - LEVEL_CHANGE_LOOKBACK_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const { data } = await admin
    .from("hazard_states")
    .select("region_id, hazard, level, created_at")
    .eq("needs_review", false)
    .gte("created_at", lookbackIso)
    .lte("created_at", cutoffDate.toISOString())
    .order("created_at", { ascending: false });

  const rows = (data ?? []) as HistoricalHazardRow[];
  const priorByKey = new Map<string, HazardLevel>();
  for (const row of rows) {
    const key = `${row.region_id}:${row.hazard}`;
    if (!priorByKey.has(key)) priorByKey.set(key, row.level);
  }

  const changes: OutlookLevelChange[] = [];
  for (const [key, current] of currentByRegionHazard) {
    const [regionId, hazard] = key.split(":") as [string, "drought" | "flood"];
    const priorLevel = priorByKey.get(key);
    const fromLevel: HazardLevel | "none" = priorLevel ?? "none";
    if (fromLevel !== current.level) {
      changes.push({ regionNameEn: regionName(regionId), hazard, fromLevel, toLevel: current.level });
    }
  }
  return changes;
}

/** Compares the latest reading against the prior one for a source and returns any woreda whose bucket classification shifted. */
function computeAnomalyShifts(
  rows: (RainfallRow | NdviRow)[],
  variable: "rainfall_anomaly" | "ndvi",
  bucketLabelOf: (pct: number) => string,
  valueOf: (row: RainfallRow | NdviRow) => number | null,
  regionName: (id: string) => string,
): OutlookAnomalyShift[] {
  const latest = latestByRegion(rows);
  const prior = secondByRegion(rows);
  const shifts: OutlookAnomalyShift[] = [];
  for (const [regionId, latestRow] of latest) {
    const priorRow = prior.get(regionId);
    if (!priorRow) continue;
    const latestValue = valueOf(latestRow);
    const priorValue = valueOf(priorRow);
    if (latestValue === null || priorValue === null) continue;
    const fromLabel = bucketLabelOf(priorValue);
    const toLabel = bucketLabelOf(latestValue);
    if (fromLabel !== toLabel) {
      shifts.push({ regionNameEn: regionName(regionId), variable, fromLabel, toLabel });
    }
  }
  return shifts;
}

function vintageAge(sourceId: CachedSourceId, periodStart: string, periodEnd: string): string {
  const age = readingAge(sourceId, { periodStart, periodEnd })!;
  const days = `${Math.max(0, age.ageDays)} days old`;
  if (age.freshness === "expired") return `${days}, too old to be used in current assessments`;
  return age.freshness === "stale" ? `${days}, an old reading` : days;
}

export type GenerateOutlookResult =
  | { status: "ok"; row: WeeklyOutlookRow }
  | { status: "already_exists"; row: WeeklyOutlookRow }
  | { status: "no_data" }
  | { status: "escalated" }
  | { status: "error"; message: string };

/**
 * Generates the weekly outlook for the period ending today. Every fact is
 * computed here in code, not asked of the model (item 2) -- the model only
 * ever writes prose about the facts it's handed, same discipline as the
 * advisory generator (lib/ai/advisory.ts), just region-wide instead of
 * per-woreda.
 */
export async function generateOutlookForCurrentPeriod(): Promise<GenerateOutlookResult> {
  const supabase = await createClient();
  const admin = createAdminClient();

  const periodEnd = new Date();
  const periodStart = new Date(periodEnd.getTime() - REPORTING_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const periodEndDate = periodEnd.toISOString().slice(0, 10);
  const periodStartDate = periodStart.toISOString().slice(0, 10);

  // Idempotent-ish: don't silently overwrite an existing bulletin for the
  // same period (see the migration's own comment) -- surface it instead.
  const { data: existing } = await supabase
    .from("weekly_outlooks")
    .select("*")
    .eq("period_start", periodStartDate)
    .eq("period_end", periodEndDate)
    .maybeSingle();
  if (existing) {
    return { status: "already_exists", row: existing as WeeklyOutlookRow };
  }

  const [{ data: regions }, { data: zones }, { data: currentHazards }, { data: currentRisks }] = await Promise.all([
    // rules_status = 'operational' excludes the multi-country demo layer's
    // pending-co-design regions from every count/denominator here -- they
    // never get an outlook entry, enforced server-side (see
    // regions.rules_status), not just left out by having no hazard data.
    supabase.from("regions").select("id, name_so, name_en, parent_id").eq("level", "woreda").eq("rules_status", "operational"),
    supabase.from("regions").select("id, name_en").eq("level", "zone"),
    supabase.from("latest_hazard_states").select("region_id, hazard, level, confidence").eq("needs_review", false),
    supabase
      .from("latest_health_risks")
      .select("region_id, disease, risk_level, window_start, window_end, rationale, cited_rule_codes")
      .eq("needs_review", false),
  ]);

  if (!regions || regions.length === 0) return { status: "no_data" };

  const regionById = new Map(((regions ?? []) as RegionRow[]).map((r) => [r.id, r]));
  const zoneById = new Map(((zones ?? []) as ZoneRow[]).map((z) => [z.id, z]));
  const regionName = (id: string) => regionById.get(id)?.name_en ?? id;
  const zoneName = (id: string) => {
    const parentId = regionById.get(id)?.parent_id;
    return parentId ? (zoneById.get(parentId)?.name_en ?? null) : null;
  };

  const heldWarnings = await countHeldWarnings([...regionById.keys()]);
  if (heldWarnings === null) {
    return { status: "error", message: "Could not check for warnings awaiting review, so nothing was generated. Try again." };
  }

  const hazardRows = (currentHazards ?? []) as LatestHazardRow[];
  if (hazardRows.length === 0) return { status: "no_data" };

  const currentByRegionHazard = new Map(hazardRows.map((r) => [`${r.region_id}:${r.hazard}`, r]));

  // --- level counts (drought/flood) -----------------------------------
  function countLevels(hazard: "drought" | "flood"): OutlookLevelCount[] {
    return HAZARD_LEVELS.map((level) => ({
      level,
      count: hazardRows.filter((r) => r.hazard === hazard && r.level === level).length,
    }));
  }

  // --- highest-risk woredas --------------------------------------------
  const byRegionMaxLevel = new Map<string, { drought: HazardLevel | null; flood: HazardLevel | null; max: HazardLevel | "none" }>();
  for (const region of regions as RegionRow[]) {
    const drought = currentByRegionHazard.get(`${region.id}:drought`)?.level ?? null;
    const flood = currentByRegionHazard.get(`${region.id}:flood`)?.level ?? null;
    byRegionMaxLevel.set(region.id, { drought, flood, max: maxLevel([drought, flood]) });
  }
  const highestRiskWoredas: OutlookWoredaSummary[] = Array.from(byRegionMaxLevel.entries())
    .filter(([, v]) => v.max !== "none" && LEVEL_SEVERITY[v.max as HazardLevel] >= LEVEL_SEVERITY.watch)
    .sort(([, a], [, b]) => LEVEL_SEVERITY[b.max as HazardLevel] - LEVEL_SEVERITY[a.max as HazardLevel])
    .slice(0, MAX_HIGHEST_RISK_WOREDAS)
    .map(([regionId, v]) => ({
      regionNameEn: regionName(regionId),
      zoneNameEn: zoneName(regionId),
      droughtLevel: v.drought,
      floodLevel: v.flood,
    }));

  // --- changes since last week (item 2 -- computed, not recalled) -----
  const levelChanges = await computeLevelChanges(admin, currentByRegionHazard, periodStart, regionName);

  // Flag any grounding/methodology change that fell inside this comparison
  // window (prior cutoff = periodStart, current = periodEnd/now) -- see
  // lib/ai/grounding-method-changes.ts's comment for why this matters: the
  // first-ever outlook's 120 level changes were 99% contaminated by the
  // 2026-08-16 EO-source rollout landing squarely inside its comparison
  // window, and nothing forced that to be surfaced instead of read as a
  // clean trend.
  const methodChangeCaveats = methodChangesInWindow(periodStart, periodEnd).map((mc) => mc.description);

  // --- anomaly shifts (CHIRPS + NDVI) -----------------------------------
  const [{ data: chirps }, { data: ndvi }] = await Promise.all([
    admin
      .from("chirps_rainfall_readings")
      .select(RAINFALL_COLUMNS)
      .order("period_start", { ascending: false })
      .limit(400),
    admin
      .from("ndvi_readings")
      .select("region_id, period_start, period_end, pct_of_mean, status")
      .order("period_start", { ascending: false })
      .limit(400),
  ]);
  const chirpsRows = (chirps ?? []) as unknown as RainfallRow[];
  const ndviRows = (ndvi ?? []) as NdviRow[];

  const anomalyShifts: OutlookAnomalyShift[] = [
    ...computeAnomalyShifts(chirpsRows, "rainfall_anomaly", chirpsBucketLabel, (r) => reliableRainfallPct(r as RainfallRow), regionName),
    ...computeAnomalyShifts(ndviRows, "ndvi", ndviBucketLabel, (r) => (r as NdviRow).pct_of_mean, regionName),
  ];

  // --- health risks + recommended actions (region-wide) -----------------
  // Scoped to watch+ severity, same threshold as highestRiskWoredas above --
  // a weekly bulletin listing every "low" risk in all 100 woredas would be
  // noise, not signal, and the full unfiltered set (every level, every
  // woreda) reliably blows the model's per-request token budget.
  const riskRows = ((currentRisks ?? []) as LatestHealthRiskRow[]).filter(
    (r) => LEVEL_SEVERITY[r.risk_level] >= LEVEL_SEVERITY.watch,
  );
  const healthRisks: OutlookHealthRiskFact[] = riskRows.map((r) => ({
    regionNameEn: regionName(r.region_id),
    disease: r.disease,
    riskLevel: r.risk_level,
    windowStart: r.window_start,
    windowEnd: r.window_end,
    citedRuleCodes: r.cited_rule_codes,
    rationale: r.rationale,
  }));

  const allCitedCodes = Array.from(new Set(riskRows.flatMap((r) => r.cited_rule_codes)));
  let actions: OutlookActionFact[] = [];
  if (allCitedCodes.length > 0) {
    const { data: candidateActions } = await supabase
      .from("recommended_actions")
      .select("id, rule_code, action_text, responsible_actor, timeframe, min_level")
      .in("rule_code", allCitedCodes);

    const applicableIds = new Set<string>();
    for (const risk of riskRows) {
      for (const action of candidateActions ?? []) {
        if (risk.cited_rule_codes.includes(action.rule_code) && isActionApplicableAtLevel(action.min_level, risk.risk_level)) {
          applicableIds.add(action.id);
        }
      }
    }
    actions = (candidateActions ?? [])
      .filter((a) => applicableIds.has(a.id))
      .map(({ rule_code, action_text, responsible_actor, timeframe }) => ({
        ruleCode: rule_code,
        actionText: action_text,
        responsibleActor: responsible_actor,
        timeframe,
      }));
  }

  // --- data vintage per source (item 1's explicit uncertainty/vintage ask) ---
  const [{ data: cdi }, { data: glofas }] = await Promise.all([
    admin.from("icpac_cdi_readings").select("region_id, dekad_start, dekad_end").order("dekad_start", { ascending: false }).limit(200),
    admin
      .from("glofas_discharge_readings")
      .select("region_id, valid_date, forecast_issued_at")
      .order("forecast_issued_at", { ascending: false })
      .limit(200),
  ]);
  const cdiLatest = maxByDate((cdi ?? []) as CdiRow[], (r) => r.dekad_end);
  const glofasLatest = maxByDate((glofas ?? []) as GlofasRow[], (r) => r.valid_date);
  const chirpsVintage = maxByDate(chirpsRows, (r) => r.period_end);
  const ndviVintage = maxByDate(ndviRows, (r) => r.period_end);

  const dataVintage: OutlookDataVintageFact[] = [
    {
      source: "Open-Meteo + AI hazard assessment",
      description: `forecast, updated daily; most recent confirmed assessment run ${periodEndDate}`,
    },
    chirpsVintage
      ? { source: "CHIRPS rainfall", description: `observed, pentad ${chirpsVintage.period_start} to ${chirpsVintage.period_end}, ${vintageAge("chirps-rainfall", chirpsVintage.period_start, chirpsVintage.period_end)}` }
      : { source: "CHIRPS rainfall", description: "no reading available yet" },
    ndviVintage
      ? {
          source: "FEWS NET eVIIRS vegetation (NDVI)",
          description: `observed, dekad ${ndviVintage.period_start} to ${ndviVintage.period_end} (${ndviVintage.status}), ${vintageAge("ndvi-eviirs", ndviVintage.period_start, ndviVintage.period_end)}`,
        }
      : { source: "FEWS NET eVIIRS vegetation (NDVI)", description: "no reading available yet" },
    cdiLatest
      ? {
          source: "ICPAC Combined Drought Indicator",
          description: `dekad starting ${cdiLatest.dekad_start}, ${vintageAge("icpac-cdi", cdiLatest.dekad_start, cdiLatest.dekad_end)} -- ICPAC's real publish lag runs 3-13 weeks behind the dekad it describes`,
        }
      : { source: "ICPAC Combined Drought Indicator", description: "no reading available yet" },
    glofasLatest
      ? {
          source: "GloFAS river discharge",
          description: `forecast for ${glofasLatest.valid_date} (+24h leadtime), ${vintageAge("glofas-discharge", glofasLatest.valid_date, glofasLatest.valid_date)}; riverine woredas only, return-period thresholds not yet computed (interim vs. long-term-average framing)`,
        }
      : { source: "GloFAS river discharge", description: "no reading available yet" },
  ];

  const facts: GenerateOutlookInput = {
    periodStart: periodStartDate,
    periodEnd: periodEndDate,
    totalWoredas: regions.length,
    droughtLevelCounts: countLevels("drought"),
    floodLevelCounts: countLevels("flood"),
    highestRiskWoredas,
    levelChanges,
    anomalyShifts,
    healthRisks,
    actions,
    dataVintage,
    methodChangeCaveats,
    heldWarnings,
  };

  const result = await generateWeeklyOutlook(facts);
  if (result.status === "escalated") {
    return { status: "escalated" };
  }

  const { data: inserted, error: insertError } = await supabase
    .from("weekly_outlooks")
    .insert({
      period_start: periodStartDate,
      period_end: periodEndDate,
      content: result.content,
      facts,
      generated_by: AI_MODEL,
    })
    .select("*")
    .single();

  if (insertError || !inserted) {
    return { status: "error", message: insertError?.message ?? "Insert failed" };
  }

  revalidatePath("/outlook");

  return { status: "ok", row: inserted as WeeklyOutlookRow };
}

export async function listOutlooks(): Promise<WeeklyOutlookRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("weekly_outlooks").select("*").order("period_end", { ascending: false }).limit(52);
  return (data ?? []) as WeeklyOutlookRow[];
}

export type ApproveOutlookResult = { status: "ok" } | { status: "error"; message: string };

/**
 * Same shape as approveAdvisoryBatch (app/advisories/actions.ts) --
 * explicitly reusing that approval pattern rather than inventing a second
 * one. Approval is not region-scoped here (see the migration comment):
 * any health_officer or admin may approve, since the bulletin covers the
 * whole region, not one woreda.
 */
export async function approveOutlook(id: string, approverName: string): Promise<ApproveOutlookResult> {
  const trimmedName = approverName.trim();
  if (!trimmedName) {
    return { status: "error", message: "Approver name is required." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Not signed in." };
  }

  const { error } = await supabase
    .from("weekly_outlooks")
    .update({
      approved_by: user.id,
      approved_by_name: trimmedName,
      published_at: new Date().toISOString(),
    })
    .eq("id", id)
    .is("published_at", null);

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/outlook");

  return { status: "ok" };
}

export type { OutlookLang };

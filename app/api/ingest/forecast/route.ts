import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWoredaCentroids, getRegionCentroids, type OpenMeteoForecast, type ForecastSummary, type WoredaCentroid } from "@/lib/data-sources/openMeteo";
import { fetchAllSignals } from "@/lib/data-sources/registry";
import { readingAge, type CachedSourceId } from "@/lib/data-sources/freshness";
import { rainfallPctUse } from "@/lib/data-sources/rainfallNormal";
import type { SeasonRainfall } from "@/lib/data-sources/seasonRainfall";
import type { NormalizedSignal } from "@/lib/data-sources/types";
import { interpretHazard, type DroughtIndicatorInput, type RainfallObservedInput, type NdviObservedInput, type RiverContext, type GlofasDischargeInput, type ExcludedReading } from "@/lib/ai/interpret";
import { anticipateHealthRisks } from "@/lib/ai/anticipate";
import type { HazardAssessment } from "@/lib/ai/schemas";
import type { ImpactRuleRow } from "@/lib/ai/validators";
import type { CdiDekad } from "@/lib/ai/sustainedDrought";
import { computeHazardNeedsReview } from "@/lib/hazard-levels";

/** The audit-relevant subset of a signal, embedded in hazard_states.raw_data.sources -- not the full raw payload (that's already the base of raw_data for open-meteo). `value` IS included (unlike the rest of `raw`) since the woreda panel needs the actual reading -- e.g. CHIRPS rainfall_mm/anomaly -- not just the attribution text; the Phase 7 "observed vs. forecast" requirement is a real number with a source and date, not prose alone. */
function toProvenance(signal: NormalizedSignal) {
  return {
    sourceId: signal.sourceId,
    attribution: signal.attribution,
    variable: signal.variable,
    value: signal.value,
    unit: signal.unit ?? null,
    periodStart: signal.periodStart,
    periodEnd: signal.periodEnd,
    publishedAt: signal.publishedAt ?? null,
    fetchedAt: signal.fetchedAt,
    /** Age when the assessment was made, as the AI was told it. Null for open-meteo, which is fetched live. */
    ageDays: readingAge(signal.sourceId, signal)?.ageDays ?? null,
  };
}

/** Sources that only ever inform flood; every other cached source is drought-only (see lib/ai/interpret.ts). */
const FLOOD_ONLY_SOURCES: ReadonlySet<string> = new Set(["glofas-discharge"]);

export const maxDuration = 300;

// Woredas are processed in bounded-concurrency batches rather than one at a
// time -- at ~5s/woreda sequential (forecast fetch + up to 2 OpenAI calls),
// 100 woredas doesn't fit inside maxDuration. 10 in parallel per batch was
// picked as a starting point, not measured against a rate-limit ceiling.
const BATCH_SIZE = 10;

type IngestResult =
  | { region_id: string; status: "ok"; hazard_state_ids: string[]; health_risks_inserted: number; escalated_health_risks: number }
  | { region_id: string; status: "escalated_interpret" }
  | { region_id: string; status: "skipped_pending_codesign" }
  | { region_id: string; status: "hazard_state_insert_failed" | "health_risks_insert_failed"; error: string }
  | { region_id: string; status: "error"; error: string };

type HazardOutcome =
  | { ok: true; hazardStateId: string; healthRisksInserted: number; escalatedHealthRisks: number }
  | { ok: false; step: "hazard_state" | "health_risks"; error: string };

type Failure = Extract<IngestResult, { error: string }>;

function isFailure(result: IngestResult): result is Failure {
  return (
    result.status === "error" ||
    result.status === "hazard_state_insert_failed" ||
    result.status === "health_risks_insert_failed"
  );
}

function addWeeksAsDate(base: Date, weeks: number): string {
  const d = new Date(base.getTime() + weeks * 7 * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * One hazard's insert -> anticipate -> insert pipeline, for one woreda.
 * Split out from processWoreda so drought and flood (assessed independently
 * by interpretHazard, see lib/ai/interpret.ts) can each run this exact same
 * path -- there's nothing hazard-specific here, anticipateHealthRisks
 * already takes a single HazardAssessment and filters rules by its hazard.
 */
async function processHazardAssessment(
  supabase: ReturnType<typeof createAdminClient>,
  woreda: WoredaCentroid,
  assessment: HazardAssessment,
  rules: ImpactRuleRow[],
  raw: OpenMeteoForecast,
  signalsUsed: NormalizedSignal[],
  signalsExcluded: NormalizedSignal[],
  validFrom: Date,
  validTo: Date,
  cdiDekads: CdiDekad[],
): Promise<HazardOutcome> {
  const needsReview = computeHazardNeedsReview(assessment.level);

  // raw_data stays the OpenMeteoForecast shape RegionPanel.tsx already reads
  // (raw_data.daily.*) -- `sources` is purely additive, since
  // OpenMeteoForecast's index signature already permits extra keys. Lists
  // every signal that actually informed THIS hazard's assessment (flood
  // only ever gets open-meteo; drought gets icpac-cdi too when available)
  // so the audit trail can say which source(s) a given assessment drew on.
  const { data: hazardState, error: hazardError } = await supabase
    .from("hazard_states")
    .insert({
      region_id: woreda.region_id,
      hazard: assessment.hazard,
      level: assessment.level,
      confidence: assessment.confidence,
      reasoning: assessment.reasoning,
      source: "ai",
      valid_from: validFrom.toISOString(),
      valid_to: validTo.toISOString(),
      raw_data: {
        ...raw,
        sources: signalsUsed.map(toProvenance),
        // Readings withheld from the AI as too old, so the panel can say so.
        ...(signalsExcluded.length > 0 ? { excludedSources: signalsExcluded.map(toProvenance) } : {}),
      },
      needs_review: needsReview,
    })
    .select("id, valid_from")
    .single();

  if (hazardError || !hazardState) {
    return { ok: false, step: "hazard_state", error: `${assessment.hazard}: ${hazardError?.message ?? "no row returned"}` };
  }

  // This assessment replaces whatever was still waiting for the same woreda and
  // hazard. A failure here only leaves old items in the queue, and the next run
  // closes them, so it must not fail the woreda.
  const { error: supersedeError } = await supabase.rpc("supersede_earlier_reviews", {
    p_hazard_state_id: hazardState.id,
  });
  if (supersedeError) {
    console.error(`supersede_earlier_reviews failed for ${woreda.name_en} ${assessment.hazard}`, supersedeError.message);
  }

  const anticipation = await anticipateHealthRisks({
    regionId: woreda.region_id,
    regionName: woreda.name_en,
    hazardAssessment: assessment,
    rules,
    cdiDekads,
  });

  const baseDate = new Date(hazardState.valid_from as string);
  const rowsToInsert = anticipation.accepted.map((risk) => ({
    region_id: woreda.region_id,
    disease: risk.disease,
    risk_level: risk.risk_level,
    window_start: addWeeksAsDate(baseDate, risk.window_start_weeks),
    window_end: addWeeksAsDate(baseDate, risk.window_end_weeks),
    derived_from_hazard_id: hazardState.id,
    rationale: risk.rationale,
    cited_rule_codes: risk.cited_rule_codes,
    rule_conditions: risk.rule_conditions,
    needs_review: needsReview || risk.risk_level === "emergency",
  }));

  if (rowsToInsert.length > 0) {
    const { error: healthRiskError } = await supabase.from("health_risks").insert(rowsToInsert);
    if (healthRiskError) {
      return { ok: false, step: "health_risks", error: `${assessment.hazard}: ${healthRiskError.message}` };
    }
  }

  return {
    ok: true,
    hazardStateId: hazardState.id as string,
    healthRisksInserted: rowsToInsert.length,
    escalatedHealthRisks: anticipation.escalatedCount,
  };
}

/** One woreda's full interpret -> (drought + flood) insert/anticipate pipeline. Never throws -- every failure mode is returned as a result so one bad woreda can't take its batch down. */
async function processWoreda(
  supabase: ReturnType<typeof createAdminClient>,
  woreda: WoredaCentroid,
  rules: ImpactRuleRow[],
): Promise<IngestResult> {
  try {
    // Routed through the source registry (lib/data-sources/registry.ts)
    // rather than calling openMeteo.ts directly -- see Section M / the
    // DataSource abstraction. Only open-meteo is registered so far, so this
    // fetches and throws identically to the old direct call: a source
    // failure surfaces as a SourceFetchOutcome (status: "error") here,
    // which gets re-thrown so the outer catch below handles it exactly as
    // it always has (this woreda fails, its batch siblings don't).
    const { outcomes: sourceOutcomes } = await fetchAllSignals([
      { region_id: woreda.region_id, lat: woreda.lat, lon: woreda.lon },
    ]);
    const openMeteoOutcome = sourceOutcomes.find((o) => o.sourceId === "open-meteo");
    if (!openMeteoOutcome || openMeteoOutcome.status === "error") {
      throw new Error(
        openMeteoOutcome?.status === "error" ? openMeteoOutcome.error : "open-meteo source not registered",
      );
    }
    const openMeteoSignal = openMeteoOutcome.signals[0];
    const raw = openMeteoSignal.raw as OpenMeteoForecast;
    const summary = openMeteoSignal.value as ForecastSummary;

    // Persisted independently of rule evaluation below -- every region gets
    // its forecast data layer stored, including one pending national
    // co-design, which the gate immediately after this stops from ever
    // reaching interpretHazard/hazard_states. See
    // supabase/migrations/20260922110000_open_meteo_decouple.sql.
    const { error: forecastInsertError } = await supabase.from("openmeteo_forecast_readings").insert({
      region_id: woreda.region_id,
      period_start: openMeteoSignal.periodStart,
      period_end: openMeteoSignal.periodEnd,
      raw_data: raw,
      fetched_at: openMeteoSignal.fetchedAt,
    });
    if (forecastInsertError) {
      throw new Error(`openmeteo_forecast_readings insert: ${forecastInsertError.message}`);
    }

    // Server-side enforcement (not a UI-only filter) of the multi-country
    // demo layer's core constraint: a region pending national co-design
    // gets its data layers ingested and displayed (the forecast insert
    // just above already happened), but must never reach
    // interpretHazard/anticipateHealthRisks or get a hazard_states/
    // health_risks row -- see regions.rules_status and
    // supabase/migrations/20260922090000_multi_country_regions.sql. Moved
    // here (was: before any fetch at all) specifically so the forecast
    // insert above always runs first for every region, gated region or not.
    if (woreda.rules_status === "pending_codesign") {
      return { region_id: woreda.region_id, status: "skipped_pending_codesign" };
    }

    // icpac-cdi is optional -- absent whenever the daily ICPAC cron hasn't
    // warmed this region's cache yet (see lib/data-sources/icpac.ts). A
    // missing reading here degrades to Open-Meteo-only drought assessment,
    // never a hard failure.
    const icpacOutcome = sourceOutcomes.find((o) => o.sourceId === "icpac-cdi");
    const icpacSignal = icpacOutcome?.status === "ok" ? icpacOutcome.signals[0] : undefined;

    const cdiDekads = (icpacSignal?.raw as { recentDekads?: CdiDekad[] } | undefined)?.recentDekads ?? [];

    let droughtIndicator: DroughtIndicatorInput | undefined;
    if (icpacSignal) {
      const icpacRaw = icpacSignal.raw as { cdi_value: number };
      const now = Date.now();
      const publishedMs = icpacSignal.publishedAt ? new Date(icpacSignal.publishedAt).getTime() : null;
      droughtIndicator = {
        cdiValue: icpacRaw.cdi_value,
        cdiClass: icpacSignal.value as string,
        dekadStart: icpacSignal.periodStart,
        dekadEnd: icpacSignal.periodEnd,
        publishedAt: icpacSignal.publishedAt ?? null,
        daysSinceDekadStart: readingAge("icpac-cdi", icpacSignal)!.ageDays,
        daysSincePublished: publishedMs !== null ? Math.round((now - publishedMs) / (24 * 60 * 60 * 1000)) : null,
      };
    }

    // chirps-rainfall is optional the same way -- absent whenever the daily
    // GitHub Actions ingest hasn't warmed this region's cache yet (see
    // scripts/gis/ingest_chirps.py / lib/data-sources/chirpsObserved.ts).
    const chirpsOutcome = sourceOutcomes.find((o) => o.sourceId === "chirps-rainfall");
    const chirpsSignal = chirpsOutcome?.status === "ok" ? chirpsOutcome.signals[0] : undefined;

    let rainfallObserved: RainfallObservedInput | undefined;
    if (chirpsSignal) {
      const chirpsValue = chirpsSignal.value as { rainfallMm: number; rainfallAnomalyPct?: number; normalPer5DaysMm?: number; lastSeason?: SeasonRainfall };
      rainfallObserved = {
        rainfallMm: chirpsValue.rainfallMm,
        rainfallAnomalyPct: chirpsValue.rainfallAnomalyPct ?? null,
        pctUse: chirpsValue.normalPer5DaysMm === undefined ? null : rainfallPctUse(chirpsValue.normalPer5DaysMm),
        lastSeason: chirpsValue.lastSeason ?? null,
        periodStart: chirpsSignal.periodStart,
        periodEnd: chirpsSignal.periodEnd,
        publishedAt: chirpsSignal.publishedAt ?? null,
        ageDays: readingAge("chirps-rainfall", chirpsSignal)!.ageDays,
      };
    }

    // ndvi-eviirs is optional the same way -- absent whenever the dekadal
    // GitHub Actions ingest hasn't warmed this region's cache yet, or
    // FEWS NET hasn't published the current dekad yet (see
    // scripts/gis/ingest_ndvi.py / lib/data-sources/ndviObserved.ts).
    const ndviOutcome = sourceOutcomes.find((o) => o.sourceId === "ndvi-eviirs");
    const ndviSignal = ndviOutcome?.status === "ok" ? ndviOutcome.signals[0] : undefined;

    let ndviObserved: NdviObservedInput | undefined;
    if (ndviSignal) {
      const ndviValueRecord = ndviSignal.value as { pctOfMean?: number; ndviValue?: number; status: "interim" | "revised" };
      ndviObserved = {
        pctOfMean: ndviValueRecord.pctOfMean ?? null,
        ndviValue: ndviValueRecord.ndviValue ?? null,
        periodStart: ndviSignal.periodStart,
        periodEnd: ndviSignal.periodEnd,
        status: ndviValueRecord.status,
        ageDays: readingAge("ndvi-eviirs", ndviSignal)!.ageDays,
      };
    }

    // River context is static (HydroRIVERS spatial join, see
    // lib/data-sources/openMeteo.ts's WoredaCentroid), not fetched per run --
    // always present once tag_riverine_woredas.py has run, unlike the three
    // optional signals above. FLOOD-only context, never drought.
    const riverContext: RiverContext | undefined =
      woreda.is_riverine !== null
        ? {
            isRiverine: woreda.is_riverine,
            basin: woreda.river_basin,
            maxStreamOrder: woreda.river_max_stream_order,
            maxDischargeCms: woreda.river_max_discharge_cms,
          }
        : undefined;

    // glofas-discharge is optional the same way as the drought-only signals
    // -- absent for any non-riverine woreda (never populated, see
    // lib/data-sources/glofasObserved.ts) and for a riverine woreda whose
    // daily GitHub Actions ingest hasn't run yet or whose reading was
    // excluded as implausible. FLOOD-only, never drought.
    const glofasOutcome = sourceOutcomes.find((o) => o.sourceId === "glofas-discharge");
    const glofasSignal = glofasOutcome?.status === "ok" ? glofasOutcome.signals[0] : undefined;

    let glofasDischarge: GlofasDischargeInput | undefined;
    if (glofasSignal) {
      const glofasValue = glofasSignal.value as {
        dischargeCms: number;
        longTermAverageCms?: number;
        returnPeriodClass?: Exclude<GlofasDischargeInput["returnPeriodClass"], null>;
        forecastIssuedAt: string;
        leadtimeHours: number;
      };
      glofasDischarge = {
        dischargeCms: glofasValue.dischargeCms,
        longTermAverageCms: glofasValue.longTermAverageCms ?? null,
        returnPeriodClass: glofasValue.returnPeriodClass ?? null,
        forecastIssuedAt: glofasValue.forecastIssuedAt,
        validDate: glofasSignal.periodStart,
        leadtimeHours: glofasValue.leadtimeHours,
        ageDays: readingAge("glofas-discharge", glofasSignal)!.ageDays,
      };
    }

    const expiredSignals = sourceOutcomes.flatMap((o) => (o.status === "ok" ? o.expired : []));
    const excludedReadings: ExcludedReading[] = expiredSignals.map((s) => ({
      sourceId: s.sourceId as CachedSourceId,
      ageDays: readingAge(s.sourceId, s)!.ageDays,
    }));

    const interpretStartedAt = new Date().toISOString();
    const interpretation = await interpretHazard({
      regionId: woreda.region_id,
      regionName: woreda.name_en,
      forecastSummary: summary,
      droughtIndicator,
      rainfallObserved,
      ndviObserved,
      riverContext,
      glofasDischarge,
      excludedReadings,
    });

    if (interpretation.status === "escalated") {
      // Today's failure replaces earlier failures in the queue. It replaces no
      // assessment, so a warning still waiting for review stays there.
      const { error: supersedeError } = await supabase
        .from("review_queue")
        .update({ status: "dismissed", resolution_reason: "superseded", resolved_at: new Date().toISOString() })
        .eq("region_id", woreda.region_id)
        .eq("stage", "interpret")
        .eq("status", "pending")
        .lt("created_at", interpretStartedAt);
      if (supersedeError) {
        console.error(`could not supersede earlier failures for ${woreda.name_en}`, supersedeError.message);
      }
      return { region_id: woreda.region_id, status: "escalated_interpret" };
    }

    // Drought and flood are two independent hazard_states rows now (the
    // fix for the bug where only one hazard was ever assessed/written per
    // woreda) -- each runs the identical insert/anticipate path. Only
    // drought's raw_data.sources includes the icpac-cdi/chirps-rainfall/
    // ndvi-eviirs signals (when present) -- flood never receives or cites
    // any of them (see interpret.ts).
    const validFrom = new Date();
    const validTo = new Date(validFrom.getTime() + 14 * 24 * 60 * 60 * 1000);

    const droughtSignalsUsed = [openMeteoSignal, icpacSignal, chirpsSignal, ndviSignal].filter(
      (s): s is NormalizedSignal => s !== undefined,
    );
    const floodSignalsUsed = [openMeteoSignal, glofasSignal].filter(
      (s): s is NormalizedSignal => s !== undefined,
    );

    const outcomes = await Promise.all(
      [
        {
          assessment: interpretation.assessments.drought,
          signalsUsed: droughtSignalsUsed,
          signalsExcluded: expiredSignals.filter((s) => !FLOOD_ONLY_SOURCES.has(s.sourceId)),
        },
        {
          assessment: interpretation.assessments.flood,
          signalsUsed: floodSignalsUsed,
          signalsExcluded: expiredSignals.filter((s) => FLOOD_ONLY_SOURCES.has(s.sourceId)),
        },
      ].map(({ assessment, signalsUsed, signalsExcluded }) =>
        processHazardAssessment(supabase, woreda, assessment, rules, raw, signalsUsed, signalsExcluded, validFrom, validTo, cdiDekads),
      ),
    );

    const failures = outcomes.filter(
      (o): o is Extract<HazardOutcome, { ok: false }> => !o.ok,
    );
    if (failures.length > 0) {
      const status = failures.some((f) => f.step === "hazard_state")
        ? "hazard_state_insert_failed"
        : "health_risks_insert_failed";
      return {
        region_id: woreda.region_id,
        status,
        error: failures.map((f) => f.error).join("; "),
      };
    }

    const successes = outcomes as Extract<HazardOutcome, { ok: true }>[];
    return {
      region_id: woreda.region_id,
      status: "ok",
      hazard_state_ids: successes.map((s) => s.hazardStateId),
      health_risks_inserted: successes.reduce((sum, s) => sum + s.healthRisksInserted, 0),
      escalated_health_risks: successes.reduce((sum, s) => sum + s.escalatedHealthRisks, 0),
    };
  } catch (err) {
    return {
      region_id: woreda.region_id,
      status: "error",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }

  // Scopes the run to one zone's ~9-14 woredas instead of all 100 -- see
  // vercel.json, which registers 11 staggered cron entries (one per zone)
  // instead of one run against every woreda.
  const requestUrl = new URL(request.url);
  const zone = requestUrl.searchParams.get("zone") ?? undefined;
  // Multi-country demo layer (see supabase/migrations/20260922110000_open_meteo_decouple.sql):
  // the 6 non-ETH regions have no zone of their own, so without a guard
  // every one of the 11 daily zone crons would fetch+insert them again --
  // 11x the Open-Meteo calls and 11 duplicate openmeteo_forecast_readings
  // rows per region per cycle, since that table is append-only. Tied to
  // one designated cron invocation (vercel.json's Afder entry, the first
  // in the list, carries &includeInternational=1) rather than a zone name,
  // so the coupling is self-documenting in the URL instead of an
  // unexplained "why does Afder's cron also touch Kenya" surprise.
  const includeInternational = requestUrl.searchParams.get("includeInternational") === "1";

  const supabase = createAdminClient();
  const startedAt = new Date();

  const { data: rules, error: rulesError } = await supabase
    .from("impact_rules")
    .select("code, hazard, lead_time_weeks, disease, condition");
  if (rulesError) {
    return NextResponse.json({ error: rulesError.message }, { status: 500 });
  }

  const woredas = await getWoredaCentroids(supabase, zone);
  if (woredas.length === 0) {
    return NextResponse.json(
      { error: zone ? `No woredas found for zone "${zone}"` : "No woredas found" },
      { status: 400 },
    );
  }

  // Appended exactly once per cycle -- only on the designated
  // includeInternational=1 invocation (see the comment above) -- not
  // zone-scoped, since region_centroids has no zone concept and these 6
  // regions don't belong to any ETH zone anyway.
  if (includeInternational) {
    const internationalRegions = (await getRegionCentroids(supabase)).filter((r) => r.country_iso3 !== "ETH");
    woredas.push(...internationalRegions);
  }

  const { data: run, error: runError } = await supabase
    .from("ingestion_runs")
    .insert({
      started_at: startedAt.toISOString(),
      total_woredas: woredas.length,
      zone: zone ?? null,
    })
    .select("id")
    .single();
  if (runError || !run) {
    return NextResponse.json(
      { error: runError?.message ?? "failed to create ingestion_runs row" },
      { status: 500 },
    );
  }
  const runId = run.id as string;

  const results: IngestResult[] = [];
  let succeededCount = 0;
  let failedCount = 0;

  for (const batch of chunk(woredas, BATCH_SIZE)) {
    const settled = await Promise.allSettled(
      batch.map((woreda) => processWoreda(supabase, woreda, rules as ImpactRuleRow[])),
    );
    const batchResults: IngestResult[] = settled.map((outcome, i) => {
      if (outcome.status === "fulfilled") {
        return outcome.value;
      }
      // processWoreda catches everything internally, so this should be
      // unreachable -- guarded anyway so a surprise rejection can't drop a
      // woreda from the run's accounting.
      return {
        region_id: batch[i].region_id,
        status: "error",
        error: outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason),
      };
    });
    results.push(...batchResults);

    const batchFailures = batchResults.filter(isFailure);
    if (batchFailures.length > 0) {
      await supabase.from("ingestion_errors").insert(
        batchFailures.map((f) => ({
          run_id: runId,
          region_id: f.region_id,
          error: f.error,
        })),
      );
    }

    succeededCount += batchResults.filter((r) => r.status === "ok").length;
    failedCount += batchFailures.length;

    // Heartbeat: persisted after every batch, not just at the end, so a run
    // killed mid-batch by the 300s timeout still leaves a readable partial
    // record (finished_at stays null, but succeeded/failed counts and the
    // heartbeat timestamp show how far it got and when it stopped).
    await supabase
      .from("ingestion_runs")
      .update({
        succeeded_count: succeededCount,
        failed_count: failedCount,
        heartbeat_at: new Date().toISOString(),
      })
      .eq("id", runId);
  }

  const finishedAt = new Date();

  await supabase
    .from("ingestion_runs")
    .update({
      finished_at: finishedAt.toISOString(),
      succeeded_count: succeededCount,
      failed_count: failedCount,
      heartbeat_at: finishedAt.toISOString(),
    })
    .eq("id", runId);

  return NextResponse.json({
    processed: woredas.length,
    run: {
      id: runId,
      zone: zone ?? null,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      wallClockMs: finishedAt.getTime() - startedAt.getTime(),
      succeeded: succeededCount,
      failed: failedCount,
    },
    results,
  });
}

"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { BrainCircuit, CircleAlert, Square } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { showsEnglishContentNote } from "@/lib/i18n/dictionaries";
import { formatLongDate, formatDateTime } from "@/lib/i18n/formatDate";
import { classifyOutcome } from "@/lib/ai/validators";
import { hasRole, type CurrentUser } from "@/lib/auth/types";
import { createAlertFromHealthRisk } from "@/app/alerts/actions";
import { LEVEL_ICONS } from "@/lib/hazard-icons";
import {
  HAZARD_TYPES,
  isActionApplicableAtLevel,
  LEVEL_BADGE_CLASSES,
  LEVEL_COLORS,
  LEVEL_SEVERITY,
  type HazardLevel,
  type HazardType,
  type HeldStatus,
} from "@/lib/hazard-levels";
import {
  formatCdiReading,
  formatGlofasReading,
  formatPercentOfMean,
  formatSignedPercent,
  type CdiClass,
  type MapLayerId,
} from "@/lib/map-layers";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkline } from "./Sparkline";
import { readingAge, type ReadingAge } from "@/lib/data-sources/freshness";
import { retryOnce } from "@/lib/supabase/retryOnce";
import { PrepareChecklists } from "./PrepareChecklists";
import { checklistsAtWatch, type ReadinessChecklist } from "@/lib/readiness";
import { StaleBadge } from "./StaleBadge";
import { HeldUpdate } from "./HeldUpdate";
import { HazardLoadError } from "./HazardLoadError";
import { layerReadingAge, type ReadingPeriods } from "./layerReadingAge";

export type SelectedRegion = {
  id: string;
  name_so: string;
  name_en: string;
  zone_so: string | null;
  zone_en: string | null;
  countryIso3: string;
  /** 'pending_codesign' swaps the current-levels/AI-reasoning/health-impact sections below for a neutral note + raw data layers -- see regions.rules_status. */
  rulesStatus: "operational" | "pending_codesign";
  /** Per hazard: why the newest assessment is not the one shown here, or null when it is. */
  held: Record<HazardType, HeldStatus | null>;
  /** Raw layer values, already computed server-side (app/dashboard/page.tsx) and carried on the clicked map feature -- only rendered for a pending_codesign region (see the "Data layers" section below); an operational region's own hazard_states-derived AI reasoning already cites these. */
  chirpsAnomalyPct: number | null;
  ndviPctOfMean: number | null;
  ndviCoverage: "source_not_available" | null;
  cdiValue: number | null;
  cdiClass: CdiClass | null;
  cdiCoverage: "source_not_available" | null;
  isRiverine: boolean;
  glofasDischargeCms: number | null;
  glofasRatio: number | null;
} & ReadingPeriods;

/**
 * SSR-safe (useSyncExternalStore, not a useEffect+useState combo) so there's
 * no post-hydration flash. Snapshot defaults to `false` (bottom sheet) for
 * the server render -- matches the task's "bottom sheet on mobile" default
 * and just widens to a right-side panel once the client confirms >=640px
 * (Tailwind's own `sm:` breakpoint, reused here for consistency).
 */
function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia("(min-width: 640px)");
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(min-width: 640px)").matches,
    () => false,
  );
}

/** latest_openmeteo_forecast row -- same raw_data.daily shape as HazardStateRow.raw_data (both ultimately come from lib/data-sources/openMeteo.ts's OpenMeteoForecast), just without the hazard-assessment fields around it. See supabase/migrations/20260922110000_open_meteo_decouple.sql. */
type OpenMeteoForecastRow = {
  raw_data: { daily?: { time?: string[]; precipitation_sum?: number[] } };
  /** When this reading was fetched -- these regions are fed by a single designated cron invocation (app/api/ingest/forecast/route.ts's includeInternational param), so a failed run leaves an older row as "latest" here. Shown explicitly (forecastAsOfTemplate) rather than left silent. */
  fetched_at: string;
};

type Provenance = {
  sourceId: string;
  attribution: string;
  periodStart?: string;
  periodEnd?: string;
  value?: number | string | Record<string, number | string>;
};

type HazardStateRow = {
  id: string;
  hazard: HazardType;
  level: HazardLevel;
  confidence: "low" | "medium" | "high" | null;
  reasoning: string | null;
  source: string;
  valid_from: string;
  raw_data: {
    daily?: { time?: string[]; precipitation_sum?: number[] };
    sources?: Provenance[];
    /** Readings withheld from this assessment as too old. */
    excludedSources?: Provenance[];
  } | null;
};

type HealthRiskRow = {
  id: string;
  disease: string;
  risk_level: HazardLevel;
  window_start: string;
  window_end: string;
  rationale: string;
  cited_rule_codes: string[];
  /** Null for risks made before rule conditions were checked. See lib/ai/ruleTriggers.ts. */
  rule_conditions: Record<string, Record<string, string>> | null;
};

type RecommendedActionRow = {
  id: string;
  rule_code: string;
  action_text: string;
  responsible_actor: string | null;
  timeframe: string | null;
  min_level: HazardLevel | null;
};

/** Age today, not when the assessment was made: what matters to a reader is how old the number is now. */
function provenanceAge(s: Provenance): ReadingAge | null {
  return s.periodStart && s.periodEnd ? readingAge(s.sourceId, { periodStart: s.periodStart, periodEnd: s.periodEnd }) : null;
}

/** For a reading this assessment did use. It may have expired since, but the "expired" badge says "not used", which would be false here. */
function usedReadingAge(s: Provenance): ReadingAge | null {
  const age = provenanceAge(s);
  return age?.freshness === "expired" ? { ...age, freshness: "stale" } : age;
}

function windowsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

/**
 * Defense-in-depth display-layer merge: latest_published_health_risks already scopes
 * out stale rows from superseded hazard assessments (the main source of
 * duplicate cards), but two rows from the SAME assessment could still
 * describe the same real-world outcome with different wording (e.g. one
 * row citing DR-01 and another citing DR-04, both genuinely "malnutrition").
 * Rows are merged only when they classify to the same outcome category AND
 * their windows overlap -- two time-phased risks under the same category
 * with non-overlapping windows are kept as separate cards deliberately.
 */
function dedupeHealthRisks(risks: HealthRiskRow[]): HealthRiskRow[] {
  const merged: HealthRiskRow[] = [];
  for (const risk of risks) {
    const category = classifyOutcome(risk.disease) ?? risk.disease;
    const matchIndex = merged.findIndex((existing) => {
      const existingCategory = classifyOutcome(existing.disease) ?? existing.disease;
      return (
        existingCategory === category &&
        windowsOverlap(existing.window_start, existing.window_end, risk.window_start, risk.window_end)
      );
    });

    if (matchIndex === -1) {
      merged.push(risk);
      continue;
    }

    const existing = merged[matchIndex];
    const keepRiskAsRepresentative = LEVEL_SEVERITY[risk.risk_level] > LEVEL_SEVERITY[existing.risk_level];
    merged[matchIndex] = {
      ...(keepRiskAsRepresentative ? risk : existing),
      window_start: existing.window_start < risk.window_start ? existing.window_start : risk.window_start,
      window_end: existing.window_end > risk.window_end ? existing.window_end : risk.window_end,
      cited_rule_codes: Array.from(new Set([...existing.cited_rule_codes, ...risk.cited_rule_codes])),
      rule_conditions: { ...existing.rule_conditions, ...risk.rule_conditions },
    };
  }
  return merged;
}

/** Rule conditions Degdeg has no data on, so the risk only holds if they are true. */
function assumedConditions(risk: HealthRiskRow): string[] {
  return Array.from(
    new Set(
      Object.values(risk.rule_conditions ?? {}).flatMap((conditions) =>
        Object.keys(conditions).filter((name) => conditions[name] === "assumed"),
      ),
    ),
  );
}

/**
 * Point 5 (Section D): the only way an alert gets created is this explicit
 * button, by an admin/health_officer, from one specific health_risk --
 * never an automatic side effect of an ingestion run. See app/alerts/
 * actions.ts for why (the needs_review-style "auto-fire hundreds of
 * unreviewed alerts" mistake this is deliberately avoiding).
 */
function CreateAlertControl({ healthRiskId }: { healthRiskId: string }) {
  const { t } = useLanguage();
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ kind: "success"; alertId: string } | { kind: "error"; message: string } | null>(
    null,
  );

  async function handleClick() {
    setPending(true);
    setResult(null);
    const outcome = await createAlertFromHealthRisk(healthRiskId);
    setPending(false);
    setResult(
      outcome.status === "success"
        ? { kind: "success", alertId: outcome.alertId }
        : { kind: "error", message: outcome.message },
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Button size="sm" variant="outline" className="h-8" disabled={pending} onClick={handleClick}>
        {pending ? t.alerts.creatingAlert : t.alerts.createAlertAction}
      </Button>
      {result?.kind === "success" && (
        <Link
          href={`/alerts/${result.alertId}`}
          className="text-xs text-success underline-offset-2 hover:underline"
        >
          {t.alerts.createAlertSuccess}
        </Link>
      )}
      {result?.kind === "error" && (
        <span className="text-xs text-destructive" role="alert">
          {result.message}
        </span>
      )}
    </div>
  );
}

export function RegionPanel({
  region,
  onClose,
  user,
}: {
  region: SelectedRegion | null;
  onClose: () => void;
  user: CurrentUser | null;
}) {
  const { lang, t } = useLanguage();
  const isDesktop = useIsDesktop();
  const [loading, setLoading] = useState(false);
  const [hazardStates, setHazardStates] = useState<HazardStateRow[]>([]);
  const [healthRisks, setHealthRisks] = useState<HealthRiskRow[]>([]);
  const [recommendedActions, setRecommendedActions] = useState<RecommendedActionRow[]>([]);
  /** Only ever populated for a pending_codesign region (see the fetch below) -- an operational region's rainfall sparkline keeps reading rainfallSource (hazard_states-derived) exactly as before. */
  const [pendingForecast, setPendingForecast] = useState<OpenMeteoForecastRow | null>(null);
  const [checklists, setChecklists] = useState<ReadinessChecklist[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!region) return;

    let cancelled = false;
    setLoading(true);

    const supabase = createClient();

    // recommended_actions has no region_id (it's rule-level, not
    // region-specific) and the whole table is tiny (~15 rules x a handful
    // of actions each) -- fetched unconditionally rather than deriving the
    // rule_code filter from healthRisks first, which would force a second
    // sequential round-trip.
    //
    // The 4th query (latest_openmeteo_forecast) only ever fires for a
    // pending_codesign region -- an operational region has no reason to
    // hit a table it never reads from, and must keep reading exactly what
    // it reads today (rainfallSource, derived from hazardStates below).
    // See supabase/migrations/20260922110000_open_meteo_decouple.sql.
    Promise.all([
      retryOnce("panel hazard levels", (signal) =>
        supabase
          .from("latest_published_hazard_states")
          .select("id, hazard, level, confidence, reasoning, source, valid_from, raw_data")
          .eq("region_id", region.id)
          .abortSignal(signal),
      ),
      retryOnce("panel health risks", (signal) =>
        supabase
          .from("latest_published_health_risks")
          .select("id, disease, risk_level, window_start, window_end, rationale, cited_rule_codes, rule_conditions")
          .eq("region_id", region.id)
          .abortSignal(signal),
      ),
      supabase
        .from("recommended_actions")
        .select("id, rule_code, action_text, responsible_actor, timeframe, min_level"),
      region.rulesStatus === "pending_codesign"
        ? supabase.from("latest_openmeteo_forecast").select("raw_data, fetched_at").eq("region_id", region.id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from("readiness_checklists").select("rule_code, hazard, title_so, title_en, steps").order("rule_code"),
    ]).then(([hazardRes, riskRes, actionsRes, forecastRes, checklistRes]) => {
      if (cancelled) return;
      setLoadFailed(Boolean(hazardRes.error || riskRes.error));
      setHazardStates((hazardRes.data as HazardStateRow[] | null) ?? []);
      setHealthRisks(
        dedupeHealthRisks((riskRes.data as HealthRiskRow[] | null) ?? []).sort(
          (a, b) => LEVEL_SEVERITY[b.risk_level] - LEVEL_SEVERITY[a.risk_level],
        ),
      );
      setRecommendedActions((actionsRes.data as RecommendedActionRow[] | null) ?? []);
      if (checklistRes.error) console.error("panel checklists: query failed", checklistRes.error.message);
      setChecklists((checklistRes.data as ReadinessChecklist[] | null) ?? []);
      setPendingForecast((forecastRes.data as OpenMeteoForecastRow | null) ?? null);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [region, reloadKey]);

  const rainfallSource = hazardStates.find(
    (h) => h.raw_data?.daily?.precipitation_sum?.length,
  );

  const prepare = checklistsAtWatch(checklists, hazardStates);

  const zoneName = region ? (lang === "so" ? region.zone_so : region.zone_en) : null;
  // Each country's own term for what these regions are -- a Kenyan county and
  // a South African district municipality are not woredas. Driven by
  // country_iso3 (see panel.titleByCountry for why not regions.level), with a
  // generic fallback for any country not yet listed.
  const unitTitle = region
    ? (t.panel.titleByCountry[region.countryIso3] ?? t.panel.titleFallback)
    : t.panel.titleFallback;
  const hasReasoning = hazardStates.some((h) => h.confidence || h.reasoning);
  const isPendingCodesign = region?.rulesStatus === "pending_codesign";
  const isHeld = Boolean(region?.held.drought || region?.held.flood);
  const hazardsUnknown = loadFailed && !loading && !isPendingCodesign;

  return (
    <Sheet open={region !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side={isDesktop ? "right" : "bottom"}
        className={
          isDesktop
            ? "w-full overflow-y-auto sm:max-w-md"
            : "max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl"
        }
      >
        {!isDesktop && <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-muted" aria-hidden />}
        <SheetHeader>
          <SheetTitle className="font-heading">
            {region ? (lang === "so" ? region.name_so : region.name_en) : ""}
          </SheetTitle>
          <SheetDescription>
            {zoneName ? `${zoneName} · ${unitTitle}` : unitTitle}
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-5 px-4 pb-6">
          {isPendingCodesign && (
            <Card className="border-l-4 border-l-muted-foreground/40 bg-muted/40 py-3">
              <CardContent className="px-3 text-sm text-muted-foreground">
                {t.panel.pendingCodesignNote}
              </CardContent>
            </Card>
          )}

          {/* Without this, a failed read would show every hazard as "none" and
              no health impacts. */}
          {hazardsUnknown && <HazardLoadError onRetry={() => setReloadKey((k) => k + 1)} />}

          {!isPendingCodesign && !hazardsUnknown && (
          <section>
            <h3 className="mb-2 text-sm font-medium text-muted-foreground">
              {t.panel.currentLevels}
            </h3>
            {loading ? (
              <div className="flex gap-2">
                <Skeleton className="h-6 w-24" />
                <Skeleton className="h-6 w-24" />
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {HAZARD_TYPES.map((hazardType) => {
                  const state = hazardStates.find((h) => h.hazard === hazardType);
                  const level = state?.level ?? "none";
                  const Icon = LEVEL_ICONS[level];
                  const isLowConfidence = state?.confidence === "low";
                  const qualifier =
                    hazardType === "flood"
                      ? t.panel.floodLimitedDataQualifier
                      : t.panel.lowConfidenceQualifier;
                  return (
                    <div key={hazardType} className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary" className={`gap-1 py-1 ${LEVEL_BADGE_CLASSES[level]}`}>
                        <Icon className="h-3 w-3 shrink-0" aria-hidden />
                        {t.hazard[hazardType]}: {t.level[level]}
                      </Badge>
                      {/* Honest disclosure, not hidden: a low-confidence
                          assessment still shows its real level, with a
                          visible qualifier explaining why confidence is
                          low -- distinct from "none" (never assessed). */}
                      {isLowConfidence && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
                          title={qualifier}
                        >
                          <CircleAlert className="h-3 w-3 shrink-0" aria-hidden />
                          {qualifier}
                        </span>
                      )}
                      {region && (
                        <HeldUpdate status={region.held[hazardType]} publishedFrom={state?.valid_from ?? null} />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          )}

          {/* AI reasoning: supporting evidence, deliberately quieter than the
              badges above -- a muted disclosure block, not part of the
              primary hierarchy. Never shown for a pending_codesign region --
              no hazard_states rows exist for one to reason about (see
              regions.rules_status), and the note card above already covers
              it. */}
          {!isPendingCodesign && !loading && hasReasoning && (
            <div className="flex flex-col gap-1.5 rounded-lg bg-muted/60 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                <BrainCircuit className="h-3.5 w-3.5" aria-hidden />
                {t.panel.aiReasoningLabel}
              </p>
              {/* hazard_states.reasoning is stored only in Somali and
                  English -- there is no Kiswahili column and no live
                  translation, by instruction. A Kiswahili reader gets the
                  English text and is told why, rather than silently
                  receiving a language they did not pick. */}
              {showsEnglishContentNote(lang) && (
                <p className="text-[11px] text-muted-foreground italic">{t.aiContentEnglishNote}</p>
              )}
              {hazardStates.map((h) => {
                // Attribution shown per licence terms (CC BY 4.0) wherever
                // a non-open-meteo source actually informed this specific
                // assessment -- open-meteo itself isn't called out here
                // since it carries no per-display attribution requirement.
                const extraSources = h.raw_data?.sources?.filter((s) => s.sourceId !== "open-meteo") ?? [];
                if (!h.confidence && !h.reasoning) return null;
                return (
                  <div key={h.id} className="flex flex-col gap-0.5">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      <span className="font-medium text-foreground/80">{t.hazard[h.hazard]}</span>
                      {region?.held[h.hazard] ? ` · ${formatLongDate(h.valid_from, lang)}` : ""}
                      {h.confidence ? ` · ${t.panel.confidence}: ${h.confidence}` : ""}
                      {h.reasoning ? ` — ${h.reasoning}` : ""}
                    </p>
                    {extraSources.map((s) => {
                      // ICPAC's CDI is dekadal, not real-time -- surfacing
                      // the actual dekad date (not just "ICPAC" attribution)
                      // is what makes the ~10-week publish lag visible to a
                      // reader instead of implied to be current-day, same
                      // honesty discipline as the flood "limited data" badge.
                      const dekadLabel =
                        s.sourceId === "icpac-cdi" && s.periodStart
                          ? t.panel.icpacDekadTemplate.replace("{date}", formatLongDate(s.periodStart, lang))
                          : null;

                      // CHIRPS is an OBSERVATION (what actually fell), not a
                      // forecast -- shown as an explicit number + period +
                      // anomaly-vs-normal, not folded silently into the
                      // reasoning prose, per the observed-vs-forecast
                      // labeling discipline.
                      let chirpsLabel: string | null = null;
                      if (s.sourceId === "chirps-rainfall" && s.periodStart && s.periodEnd && typeof s.value === "object" && s.value) {
                        const value = s.value as { rainfallMm?: number; rainfallAnomalyPct?: number };
                        // typeof checks, not `!== undefined` -- a reading
                        // that's genuinely missing/excluded must never reach
                        // .toFixed() unguarded (see lib/map-layers.ts's
                        // formatter functions' doc comment for the class of
                        // bug this closes, confirmed live on the map's own
                        // hover tooltip; hardened here defensively too).
                        const mmText =
                          typeof value.rainfallMm === "number"
                            ? t.panel.chirpsObservedTemplate.replace("{mm}", value.rainfallMm.toFixed(1))
                            : null;
                        const periodText = t.panel.chirpsPeriodTemplate
                          .replace("{start}", formatLongDate(s.periodStart, lang))
                          .replace("{end}", formatLongDate(s.periodEnd, lang));
                        const anomalyText =
                          typeof value.rainfallAnomalyPct === "number"
                            ? t.panel.chirpsAnomalyTemplate.replace(
                                "{pct}",
                                `${value.rainfallAnomalyPct >= 0 ? "+" : ""}${value.rainfallAnomalyPct.toFixed(0)}%`,
                              )
                            : t.panel.chirpsAnomalyUnavailable;
                        chirpsLabel = mmText ? `${mmText} (${anomalyText}), ${periodText}` : null;
                      }

                      // NDVI: pctOfMean (FEWS NET's own precomputed anomaly)
                      // is the PRIMARY figure shown, matching what actually
                      // drives interpret.ts's reasoning -- raw NDVI is a
                      // secondary parenthetical, not the headline number.
                      // The interim/revised tag surfaces this source's one
                      // real departure from CHIRPS/ICPAC: a reading younger
                      // than ~30 days may still change.
                      let ndviLabel: string | null = null;
                      let ndviStatusTag: string | null = null;
                      if (s.sourceId === "ndvi-eviirs" && s.periodStart && s.periodEnd && typeof s.value === "object" && s.value) {
                        const value = s.value as { pctOfMean?: number; ndviValue?: number; status?: "interim" | "revised" };
                        if (typeof value.pctOfMean === "number") {
                          const pctText = t.panel.ndviObservedTemplate.replace("{pct}", value.pctOfMean.toFixed(0));
                          const rawText =
                            typeof value.ndviValue === "number"
                              ? ` (${t.panel.ndviRawValueTemplate.replace("{value}", value.ndviValue.toFixed(2))})`
                              : "";
                          const periodText = t.panel.chirpsPeriodTemplate
                            .replace("{start}", formatLongDate(s.periodStart, lang))
                            .replace("{end}", formatLongDate(s.periodEnd, lang));
                          ndviLabel = `${pctText}${rawText}, ${periodText}`;
                          ndviStatusTag = value.status === "revised" ? t.panel.ndviRevisedTag : t.panel.ndviInterimTag;
                        }
                      }

                      // GloFAS: return-period CLASS is the headline figure
                      // when thresholds exist (matches what interpret.ts is
                      // given -- no raw m3/s number shown either, same
                      // "threshold-exceedance, not a raw reading" discipline
                      // as the AI prompt). Until thresholds are computed
                      // (see docs/data-sources.md), falls back to the same
                      // interim raw-discharge-vs-long-term-average framing
                      // interpret.ts uses, explicitly labeled as such.
                      let glofasLabel: string | null = null;
                      if (s.sourceId === "glofas-discharge" && typeof s.value === "object" && s.value) {
                        const value = s.value as {
                          dischargeCms?: number;
                          longTermAverageCms?: number;
                          returnPeriodClass?: string;
                        };
                        const classLabel =
                          value.returnPeriodClass === "below_2yr"
                            ? t.panel.glofasClassBelow2yr
                            : value.returnPeriodClass === "2yr_5yr"
                              ? t.panel.glofasClass2yr5yr
                              : value.returnPeriodClass === "5yr_20yr"
                                ? t.panel.glofasClass5yr20yr
                                : value.returnPeriodClass === "above_20yr"
                                  ? t.panel.glofasClassAbove20yr
                                  : null;
                        const dateText = s.periodStart
                          ? ` (${t.panel.glofasValidDateTemplate.replace("{date}", formatLongDate(s.periodStart, lang))})`
                          : "";
                        if (classLabel) {
                          glofasLabel = `${t.panel.glofasReturnPeriodTemplate.replace("{class}", classLabel)}${dateText}`;
                        } else if (typeof value.dischargeCms === "number") {
                          const ratioText =
                            typeof value.longTermAverageCms === "number" && value.longTermAverageCms > 0
                              ? t.panel.glofasInterimRatioTemplate.replace(
                                  "{ratio}",
                                  (value.dischargeCms / value.longTermAverageCms).toFixed(1),
                                )
                              : "";
                          const interimText = t.panel.glofasInterimTemplate
                            .replace("{cms}", value.dischargeCms.toFixed(0))
                            .replace("{ratio}", ratioText);
                          glofasLabel = `${interimText}${dateText}`;
                        }
                      }

                      return (
                        <div key={s.sourceId} className="flex flex-col gap-0.5">
                        <p className="text-[10px] text-muted-foreground/70 italic">
                          {s.attribution}
                          {dekadLabel ? ` — ${dekadLabel}` : ""}
                          {chirpsLabel ? ` — ${chirpsLabel}` : ""}
                          {ndviLabel ? ` — ${ndviLabel}` : ""}
                          {ndviStatusTag ? ` (${ndviStatusTag})` : ""}
                          {glofasLabel ? ` — ${glofasLabel}` : ""}
                        </p>
                        <StaleBadge sourceId={s.sourceId} age={usedReadingAge(s)} />
                        </div>
                      );
                    })}
                    {h.raw_data?.excludedSources?.map((s) => (
                      <div key={s.sourceId} className="flex flex-col gap-0.5">
                        <p className="text-[10px] text-muted-foreground/70 italic">{s.attribution}</p>
                        <StaleBadge sourceId={s.sourceId} age={provenanceAge(s)} />
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}

          <Separator />

          <section>
            <h3 className="mb-2 text-sm font-medium text-muted-foreground">
              {t.panel.rainfallTitle}
            </h3>
            {loading ? (
              <Skeleton className="h-16 w-full" />
            ) : isPendingCodesign ? (
              // pending_codesign path: hazard_states never gets a row for
              // this region, so rainfallSource is always empty -- read the
              // independently-persisted forecast instead (see
              // pendingForecast's fetch above). Operational regions never
              // reach this branch. These regions are fed by a single
              // designated cron invocation (route.ts's includeInternational
              // param), not one-per-zone like ETH -- a failed run leaves an
              // older row as "latest", so the fetch timestamp is always
              // shown alongside the reading, not just on request.
              pendingForecast?.raw_data?.daily?.precipitation_sum ? (
                <>
                  <Sparkline
                    values={pendingForecast.raw_data.daily.precipitation_sum}
                    labels={pendingForecast.raw_data.daily.time ?? []}
                    unit={t.panel.rainfallUnit}
                  />
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    {formatDateTime(pendingForecast.fetched_at, lang, t.panel.forecastAsOfTemplate)}
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">{t.map.noData}</p>
              )
            ) : rainfallSource?.raw_data?.daily?.precipitation_sum ? (
              <Sparkline
                values={rainfallSource.raw_data.daily.precipitation_sum}
                labels={rainfallSource.raw_data.daily.time ?? []}
                unit={t.panel.rainfallUnit}
              />
            ) : (
              <p className="text-sm text-muted-foreground">{t.map.noData}</p>
            )}
          </section>

          <Separator />

          {isPendingCodesign && region && (
            <section>
              {/* No second "rules pending" line here: the banner at the top of
                  the panel (pendingCodesignNote) already states it, and this
                  section sits where an operational woreda's health-impact
                  alert card would be -- a card that can never appear for a
                  pending region, since health_risks never gets a row for one
                  (the server-side gate in
                  app/api/ingest/forecast/route.ts). */}
              <h3 className="mb-2 text-sm font-medium text-muted-foreground">
                {t.panel.dataLayersTitle}
              </h3>
              <DataLayersList region={region} />
            </section>
          )}

          {!isPendingCodesign && !hazardsUnknown && (
          <section>
            <h3 className="mb-2 text-sm font-medium text-muted-foreground">
              {t.panel.healthImpactsTitle}
            </h3>
            {isHeld && !loading && healthRisks.length > 0 && (
              <p className="mb-2 text-xs text-muted-foreground">{t.heldUpdate.healthImpactsNote}</p>
            )}
            {loading ? (
              <div className="flex flex-col gap-2">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : healthRisks.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.panel.noHealthImpacts}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {healthRisks.map((risk) => {
                  const Icon = LEVEL_ICONS[risk.risk_level];
                  const assumed = assumedConditions(risk);
                  const applicableActions = recommendedActions.filter(
                    (action) =>
                      risk.cited_rule_codes.includes(action.rule_code) &&
                      isActionApplicableAtLevel(action.min_level, risk.risk_level),
                  );
                  return (
                    <Card
                      key={risk.id}
                      className="gap-2 border-l-4 py-3"
                      style={{ borderLeftColor: LEVEL_COLORS[risk.risk_level] }}
                    >
                      <CardHeader className="px-3">
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle className="text-sm leading-snug">{risk.disease}</CardTitle>
                          <Badge
                            variant="secondary"
                            className={`shrink-0 gap-1 py-1 ${LEVEL_BADGE_CLASSES[risk.risk_level]}`}
                          >
                            <Icon className="h-3 w-3 shrink-0" aria-hidden />
                            {t.level[risk.risk_level]}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="px-3 text-xs text-muted-foreground">
                        <p>
                          {t.panel.windowLabel}: {risk.window_start} → {risk.window_end}
                        </p>
                        <p className="mt-1 leading-relaxed">{risk.rationale}</p>
                        {risk.cited_rule_codes.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {risk.cited_rule_codes.map((code) => (
                              <span
                                key={code}
                                className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                              >
                                {code}
                              </span>
                            ))}
                          </div>
                        )}

                        {assumed.length > 0 && (
                          <p className="mt-1.5 text-foreground">
                            {t.panel.assumedTemplate.replace(
                              "{conditions}",
                              assumed.map((name) => t.panel.assumedConditions[name] ?? name).join(", "),
                            )}
                          </p>
                        )}

                        {/* action_text/responsible_actor/timeframe are
                            authored in English in the rules table
                            (docs/impact-rules-v1.md Part C) -- shown as-is
                            regardless of language toggle, same convention as
                            disease/rationale above. Only the chrome (labels)
                            is bilingual. */}
                        <div className="mt-2 flex flex-col gap-1.5 border-t border-border pt-2">
                          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            {t.recommendedActions.title}
                          </p>
                          {applicableActions.length === 0 ? (
                            <p className="text-xs text-muted-foreground">{t.recommendedActions.empty}</p>
                          ) : (
                            <ul className="flex flex-col gap-1.5">
                              {applicableActions.map((action) => (
                                <li key={action.id} className="flex items-start gap-1.5">
                                  <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                                  <div className="flex flex-col gap-0.5">
                                    <span className="text-xs leading-snug text-foreground">
                                      {action.action_text}
                                    </span>
                                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
                                      <span>
                                        {t.recommendedActions.responsibleActorLabel}:{" "}
                                        {action.responsible_actor ?? t.recommendedActions.unspecified}
                                      </span>
                                      <span>
                                        {t.recommendedActions.timeframeLabel}:{" "}
                                        {action.timeframe ?? t.recommendedActions.unspecified}
                                      </span>
                                      <span className="rounded border border-border bg-muted px-1 py-0.5 font-mono">
                                        {action.rule_code}
                                      </span>
                                    </span>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        {hasRole(user, ["admin", "health_officer"]) && (
                          <div className="mt-2 border-t border-border pt-2">
                            <CreateAlertControl healthRiskId={risk.id} />
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
          )}

          {!isPendingCodesign && !hazardsUnknown && !loading && prepare.length > 0 && (
            <>
              <Separator />
              <PrepareChecklists checklists={prepare} isHeld={prepare.some((c) => region?.held[c.hazard])} />
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Raw NDVI/CDI/GloFAS readings for a pending_codesign region, reusing the
 * same formatters HazardMap.tsx's hover tooltip uses -- no separate fetch,
 * the values are already on `region` (threaded through from the clicked
 * map feature's WoredaProperties, see HazardMap.tsx's click handler).
 * Rainfall has its own sparkline section above already; CHIRPS's anomaly
 * number is included here too since that section only shows the raw daily
 * forecast, not the observed-rainfall anomaly.
 */
function DataLayersList({ region }: { region: SelectedRegion }) {
  const { t } = useLanguage();

  const rainfall = formatSignedPercent(region.chirpsAnomalyPct);
  const ndvi = formatPercentOfMean(region.ndviPctOfMean, region.ndviCoverage);
  const cdi = formatCdiReading(region.cdiValue, region.cdiClass, region.cdiCoverage);
  const glofas = formatGlofasReading(region.isRiverine, region.glofasDischargeCms, region.glofasRatio);

  function renderRow(
    label: string,
    status: ReturnType<typeof formatGlofasReading> | ReturnType<typeof formatCdiReading> | ReturnType<typeof formatPercentOfMean>,
    layer: MapLayerId,
    valueText?: string,
  ) {
    const reading = status.kind === "value" ? layerReadingAge(layer, region) : null;
    let text: string;
    if (status.kind === "not_applicable") text = t.mapLayers.notApplicable;
    else if (status.kind === "no_data") text = t.mapLayers.noUsableData;
    else text = valueText ?? "";
    return (
      <li className="flex flex-col items-end gap-0.5 text-sm">
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-muted-foreground">{label}</span>
          <span className={status.kind === "value" ? "text-foreground" : "text-muted-foreground italic"}>{text}</span>
        </div>
        {reading && <StaleBadge {...reading} />}
      </li>
    );
  }

  return (
    <ul className="flex flex-col gap-1.5">
      {renderRow(t.mapLayers.layerNames.rainfall_anomaly, rainfall, "rainfall_anomaly", rainfall.kind === "value" ? `${rainfall.text}${t.mapLayers.unitsShort.rainfallAnomaly}` : undefined)}
      {renderRow(t.mapLayers.layerNames.ndvi, ndvi, "ndvi", ndvi.kind === "value" ? `${ndvi.text}${t.mapLayers.unitsShort.ndvi}` : undefined)}
      {renderRow(
        t.mapLayers.layerNames.cdi,
        cdi,
        "cdi",
        cdi.kind === "value" ? `${t.mapLayers.cdiClassLabels[cdi.cdiClass]} (${cdi.text})` : undefined,
      )}
      {renderRow(t.mapLayers.layerNames.glofas, glofas, "glofas", glofas.kind === "value" ? glofas.text : undefined)}
    </ul>
  );
}

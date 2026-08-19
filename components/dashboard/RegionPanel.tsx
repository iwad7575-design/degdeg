"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { BrainCircuit, CircleAlert, Square } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { formatLongDate } from "@/lib/i18n/formatDate";
import { classifyOutcome } from "@/lib/ai/validators";
import { hasRole, type CurrentUser } from "@/lib/auth/types";
import { createAlertFromHealthRisk } from "@/app/alerts/actions";
import {
  HAZARD_TYPES,
  isActionApplicableAtLevel,
  LEVEL_BADGE_CLASSES,
  LEVEL_COLORS,
  LEVEL_ICONS,
  LEVEL_SEVERITY,
  type HazardLevel,
  type HazardType,
} from "@/lib/hazard-levels";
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

export type SelectedRegion = {
  id: string;
  name_so: string;
  name_en: string;
  zone_so: string | null;
  zone_en: string | null;
};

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
    sources?: {
      sourceId: string;
      attribution: string;
      periodStart?: string;
      periodEnd?: string;
      value?: number | string | Record<string, number | string>;
    }[];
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
};

type RecommendedActionRow = {
  id: string;
  rule_code: string;
  action_text: string;
  responsible_actor: string | null;
  timeframe: string | null;
  min_level: HazardLevel | null;
};

function windowsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

/**
 * Defense-in-depth display-layer merge: latest_health_risks already scopes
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
    };
  }
  return merged;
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
    Promise.all([
      supabase
        .from("latest_hazard_states")
        .select("id, hazard, level, confidence, reasoning, source, valid_from, raw_data")
        .eq("region_id", region.id),
      supabase
        .from("latest_health_risks")
        .select("id, disease, risk_level, window_start, window_end, rationale, cited_rule_codes")
        .eq("region_id", region.id),
      supabase
        .from("recommended_actions")
        .select("id, rule_code, action_text, responsible_actor, timeframe, min_level"),
    ]).then(([hazardRes, riskRes, actionsRes]) => {
      if (cancelled) return;
      setHazardStates((hazardRes.data as HazardStateRow[] | null) ?? []);
      setHealthRisks(
        dedupeHealthRisks((riskRes.data as HealthRiskRow[] | null) ?? []).sort(
          (a, b) => LEVEL_SEVERITY[b.risk_level] - LEVEL_SEVERITY[a.risk_level],
        ),
      );
      setRecommendedActions((actionsRes.data as RecommendedActionRow[] | null) ?? []);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [region]);

  const rainfallSource = hazardStates.find(
    (h) => h.raw_data?.daily?.precipitation_sum?.length,
  );

  const zoneName = region ? (lang === "so" ? region.zone_so : region.zone_en) : null;
  const hasReasoning = hazardStates.some((h) => h.confidence || h.reasoning);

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
            {zoneName ? `${zoneName} · ${t.panel.title}` : t.panel.title}
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-5 px-4 pb-6">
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
                    <div key={hazardType} className="flex items-center gap-1.5">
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
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* AI reasoning: supporting evidence, deliberately quieter than the
              badges above -- a muted disclosure block, not part of the
              primary hierarchy. */}
          {!loading && hasReasoning && (
            <div className="flex flex-col gap-1.5 rounded-lg bg-muted/60 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                <BrainCircuit className="h-3.5 w-3.5" aria-hidden />
                {t.panel.aiReasoningLabel}
              </p>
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
                        <p key={s.sourceId} className="text-[10px] text-muted-foreground/70 italic">
                          {s.attribution}
                          {dekadLabel ? ` — ${dekadLabel}` : ""}
                          {chirpsLabel ? ` — ${chirpsLabel}` : ""}
                          {ndviLabel ? ` — ${ndviLabel}` : ""}
                          {ndviStatusTag ? ` (${ndviStatusTag})` : ""}
                          {glofasLabel ? ` — ${glofasLabel}` : ""}
                        </p>
                      );
                    })}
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

          <section>
            <h3 className="mb-2 text-sm font-medium text-muted-foreground">
              {t.panel.healthImpactsTitle}
            </h3>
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
        </div>
      </SheetContent>
    </Sheet>
  );
}

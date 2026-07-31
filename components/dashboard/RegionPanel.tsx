"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { classifyOutcome } from "@/lib/ai/validators";
import {
  HAZARD_TYPES,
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkline } from "./Sparkline";

export type SelectedRegion = {
  id: string;
  name_so: string;
  name_en: string;
};

type HazardStateRow = {
  id: string;
  hazard: HazardType;
  level: HazardLevel;
  confidence: "low" | "medium" | "high" | null;
  reasoning: string | null;
  source: string;
  valid_from: string;
  raw_data: { daily?: { time?: string[]; precipitation_sum?: number[] } } | null;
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

export function RegionPanel({
  region,
  onClose,
}: {
  region: SelectedRegion | null;
  onClose: () => void;
}) {
  const { lang, t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [hazardStates, setHazardStates] = useState<HazardStateRow[]>([]);
  const [healthRisks, setHealthRisks] = useState<HealthRiskRow[]>([]);

  useEffect(() => {
    if (!region) return;

    let cancelled = false;
    setLoading(true);

    const supabase = createClient();

    Promise.all([
      supabase
        .from("latest_hazard_states")
        .select("id, hazard, level, confidence, reasoning, source, valid_from, raw_data")
        .eq("region_id", region.id),
      supabase
        .from("latest_health_risks")
        .select("id, disease, risk_level, window_start, window_end, rationale, cited_rule_codes")
        .eq("region_id", region.id),
    ]).then(([hazardRes, riskRes]) => {
      if (cancelled) return;
      setHazardStates((hazardRes.data as HazardStateRow[] | null) ?? []);
      setHealthRisks(
        dedupeHealthRisks((riskRes.data as HealthRiskRow[] | null) ?? []).sort(
          (a, b) => LEVEL_SEVERITY[b.risk_level] - LEVEL_SEVERITY[a.risk_level],
        ),
      );
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [region]);

  const rainfallSource = hazardStates.find(
    (h) => h.raw_data?.daily?.precipitation_sum?.length,
  );

  return (
    <Sheet open={region !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="font-heading">
            {region ? (lang === "so" ? region.name_so : region.name_en) : ""}
          </SheetTitle>
          <SheetDescription>{t.panel.title}</SheetDescription>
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
              <div className="flex flex-wrap gap-2">
                {HAZARD_TYPES.map((hazardType) => {
                  const state = hazardStates.find((h) => h.hazard === hazardType);
                  const level = state?.level ?? "none";
                  const Icon = LEVEL_ICONS[level];
                  return (
                    <Badge
                      key={hazardType}
                      variant="secondary"
                      className={`gap-1 py-1 ${LEVEL_BADGE_CLASSES[level]}`}
                    >
                      <Icon className="h-3 w-3 shrink-0" aria-hidden />
                      {t.hazard[hazardType]}: {t.level[level]}
                    </Badge>
                  );
                })}
              </div>
            )}
            {!loading &&
              hazardStates.some((h) => h.confidence) &&
              hazardStates.map((h) =>
                h.confidence ? (
                  <p key={h.id} className="mt-1.5 text-xs text-muted-foreground">
                    {t.hazard[h.hazard]} — {t.panel.confidence}: {h.confidence}
                    {h.reasoning ? ` — ${h.reasoning}` : ""}
                  </p>
                ) : null,
              )}
          </section>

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
                          <p className="mt-1.5 font-mono text-[11px] text-muted-foreground/80">
                            {risk.cited_rule_codes.join(", ")}
                          </p>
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

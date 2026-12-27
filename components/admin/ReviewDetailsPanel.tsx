"use client";

import { CircleHelp, EyeOff } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { formatLongDate } from "@/lib/i18n/formatDate";
import { Badge } from "@/components/ui/badge";
import { StaleBadge } from "@/components/dashboard/StaleBadge";
import { daysSince, readingAge } from "@/lib/data-sources/freshness";
import { LEVEL_ICONS } from "@/lib/hazard-icons";
import { isActionApplicableAtLevel, LEVEL_BADGE_CLASSES } from "@/lib/hazard-levels";
import type { ReviewAction, ReviewDetail, ReviewDetails, ReviewRisk, ReviewRule, ReviewSource } from "@/lib/reviewDetails";

function sourceName(sourceId: string, t: Dictionary): string {
  switch (sourceId) {
    case "open-meteo":
      return t.admin.openMeteoName;
    case "icpac-cdi":
      return t.mapLayers.layerNames.cdi;
    case "chirps-rainfall":
      return `${t.mapLayers.layerNames.rainfall_anomaly} (CHIRPS)`;
    case "ndvi-eviirs":
      return `${t.mapLayers.layerNames.ndvi} (NDVI)`;
    case "glofas-discharge":
      return t.mapLayers.layerNames.glofas;
    default:
      return sourceId;
  }
}

function readingText(source: ReviewSource, t: Dictionary): string | null {
  const { value } = source;
  if (typeof value === "string") {
    return t.mapLayers.cdiClassLabels[value as keyof typeof t.mapLayers.cdiClassLabels] ?? value;
  }
  if (typeof value !== "object" || value === null) return null;
  const number = (name: string) => (typeof value[name] === "number" ? (value[name] as number) : null);

  const forecastMm = number("totalPrecipitationMm");
  if (forecastMm !== null) return t.admin.forecastRainTemplate.replace("{mm}", forecastMm.toFixed(1));

  const observedMm = number("rainfallMm");
  if (observedMm !== null) {
    const anomaly = number("rainfallAnomalyPct");
    const anomalyText =
      anomaly === null
        ? t.panel.chirpsAnomalyUnavailable
        : t.panel.chirpsAnomalyTemplate.replace("{pct}", `${anomaly >= 0 ? "+" : ""}${anomaly.toFixed(0)}%`);
    return `${t.panel.chirpsObservedTemplate.replace("{mm}", observedMm.toFixed(1))} (${anomalyText})`;
  }

  const pctOfMean = number("pctOfMean");
  if (pctOfMean !== null) return t.panel.ndviObservedTemplate.replace("{pct}", pctOfMean.toFixed(0));

  const discharge = number("dischargeCms");
  if (discharge !== null) {
    const average = number("longTermAverageCms");
    return t.panel.glofasInterimTemplate
      .replace("{cms}", discharge.toFixed(0))
      .replace("{ratio}", average ? t.panel.glofasInterimRatioTemplate.replace("{ratio}", (discharge / average).toFixed(1)) : "");
  }
  return null;
}

function SourceRow({ source, used }: { source: ReviewSource; used: boolean }) {
  const { lang, t } = useLanguage();
  const age = readingAge(source.sourceId, source);
  // open-meteo has no reading age: what matters is when the forecast was fetched.
  const ageDays = age?.ageDays ?? daysSince(source.fetchedAt);
  const reading = readingText(source, t);
  const start = formatLongDate(source.periodStart, lang);
  const end = formatLongDate(source.periodEnd, lang);
  return (
    <li className="flex flex-col gap-0.5">
      <p>
        <span className="font-medium text-foreground">{sourceName(source.sourceId, t)}</span>
        {reading ? `: ${reading}` : ""}
      </p>
      <p className="text-muted-foreground">
        {start === end ? start : `${start} – ${end}`}
        {/* The badge below already gives the age of an old reading. */}
        {(!age || age.freshness === "current") &&
          ` · ${(age ? t.admin.readingAgeTemplate : t.admin.forecastAgeTemplate).replace("{days}", String(ageDays))}`}
      </p>
      {/* The "expired" badge says "not used", which would be false for a source this assessment did use. */}
      <StaleBadge
        sourceId={source.sourceId}
        age={used && age?.freshness === "expired" ? { ...age, freshness: "stale" } : age}
      />
    </li>
  );
}

function RiskItem({ risk, rules, actions }: { risk: ReviewRisk; rules: ReviewRule[]; actions: ReviewAction[] }) {
  const { t } = useLanguage();
  const Icon = LEVEL_ICONS[risk.risk_level];
  const shownActions = actions.filter(
    (action) =>
      risk.cited_rule_codes.includes(action.rule_code) && isActionApplicableAtLevel(action.min_level, risk.risk_level),
  );
  return (
    <li className="flex flex-col gap-1.5 rounded-md border border-border p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-foreground">{risk.disease}</span>
        <Badge variant="secondary" className={`gap-1 ${LEVEL_BADGE_CLASSES[risk.risk_level]}`}>
          <Icon className="h-3 w-3 shrink-0" aria-hidden />
          {t.level[risk.risk_level]}
        </Badge>
      </div>
      {risk.risk_level === "emergency" && (
        <p className="flex items-start gap-1 font-medium text-foreground">
          <EyeOff className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
          {t.admin.emergencyRiskStaysHidden}
        </p>
      )}
      <p className="text-muted-foreground">
        {t.panel.windowLabel}: {risk.window_start} → {risk.window_end}
      </p>
      <p className="leading-relaxed text-muted-foreground">{risk.rationale}</p>

      {risk.cited_rule_codes.map((code) => {
        const rule = rules.find((r) => r.code === code);
        const conditions = risk.rule_conditions?.[code];
        const assumed = Object.keys(conditions ?? {}).filter((name) => conditions?.[name] === "assumed");
        return (
          <div key={code} className="flex flex-col gap-0.5">
            <p className="text-muted-foreground">
              <span className="font-mono text-foreground">{code}</span>
              {rule ? ` ${rule.pathway} (${rule.evidence_ref})` : ""}
            </p>
            {!conditions ? (
              <p className="flex items-start gap-1 font-medium text-foreground">
                <CircleHelp className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                {t.admin.ruleNotChecked}
              </p>
            ) : (
              assumed.length > 0 && (
                <p className="flex items-start gap-1 font-medium text-foreground">
                  <CircleHelp className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                  {t.panel.assumedTemplate.replace(
                    "{conditions}",
                    assumed.map((name) => t.panel.assumedConditions[name] ?? name).join(", "),
                  )}
                </p>
              )
            )}
          </div>
        );
      })}

      <p className="font-medium text-foreground">{t.recommendedActions.title}</p>
      {shownActions.length === 0 ? (
        <p className="text-muted-foreground">{t.recommendedActions.empty}</p>
      ) : (
        <ul className="list-disc pl-4 text-muted-foreground">
          {shownActions.map((action) => (
            <li key={action.id}>
              {action.action_text}
              {action.responsible_actor ? ` · ${action.responsible_actor}` : ""}
              {action.timeframe ? ` · ${action.timeframe}` : ""}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** What confirming one held warning will publish, and what it is based on. */
export function ReviewDetailsPanel({
  detail,
  rules,
  actions,
}: { detail: ReviewDetail } & Pick<ReviewDetails, "rules" | "actions">) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col gap-3 text-xs">
      <section className="flex flex-col gap-1.5">
        <h3 className="font-semibold text-foreground">{t.admin.dataUsedTitle}</h3>
        {detail.sources.length === 0 ? (
          <p className="text-muted-foreground">{t.admin.noSources}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {detail.sources.map((source) => (
              <SourceRow key={source.sourceId} source={source} used />
            ))}
          </ul>
        )}
        {detail.excludedSources.length > 0 && (
          <>
            <h4 className="font-medium text-foreground">{t.admin.dataNotUsedTitle}</h4>
            <ul className="flex flex-col gap-1.5">
              {detail.excludedSources.map((source) => (
                <SourceRow key={source.sourceId} source={source} used={false} />
              ))}
            </ul>
          </>
        )}
      </section>
      <section className="flex flex-col gap-1.5">
        <h3 className="font-semibold text-foreground">
          {t.admin.risksTitle} ({detail.risks.length})
        </h3>
        {detail.risks.length === 0 ? (
          <p className="text-muted-foreground">{t.admin.noRisks}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {detail.risks.map((risk) => (
              <RiskItem key={risk.id} risk={risk} rules={rules} actions={actions} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

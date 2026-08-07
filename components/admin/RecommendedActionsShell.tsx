"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { HAZARD_LEVELS, type HazardLevel } from "@/lib/hazard-levels";
import { updateRecommendedAction } from "@/app/admin/actions/actions";
import type { CurrentUser } from "@/lib/auth/types";

type Rule = { code: string; hazard: "drought" | "flood" | "any"; disease: string; evidence_ref: string | null };

type ActionRow = {
  id: string;
  rule_code: string;
  action_text: string;
  responsible_actor: string | null;
  timeframe: string | null;
  min_level: HazardLevel | null;
  source_ref: string | null;
  provenance: "rules_table" | "sop";
  sort_order: number;
};

function ActionEditRow({ action }: { action: ActionRow }) {
  const { t } = useLanguage();
  const [responsibleActor, setResponsibleActor] = useState(action.responsible_actor ?? "");
  const [timeframe, setTimeframe] = useState(action.timeframe ?? "");
  const [minLevel, setMinLevel] = useState<HazardLevel | "">(action.min_level ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSave() {
    setSaving(true);
    setSaved(false);
    const result = await updateRecommendedAction(action.id, {
      responsible_actor: responsibleActor.trim() || null,
      timeframe: timeframe.trim() || null,
      min_level: minLevel === "" ? null : minLevel,
    });
    setSaving(false);
    if (result.status === "success") setSaved(true);
  }

  return (
    <div className="flex flex-col gap-2 border-t border-border py-3 first:border-t-0 first:pt-0">
      <div className="flex items-start justify-between gap-2">
        {/* action_text/source_ref are authored in English in the rules
            table (docs/impact-rules-v1.md Part C) -- shown as-is regardless
            of language toggle, same as health_risks.rationale/disease
            elsewhere in the app. Only chrome (labels below) is bilingual. */}
        <p className="text-sm text-foreground">{action.action_text}</p>
        <Badge variant="outline" className="shrink-0 text-[10px]">
          {action.provenance === "sop"
            ? t.recommendedActions.adminProvenanceSop
            : t.recommendedActions.adminProvenanceRulesTable}
        </Badge>
      </div>
      {action.source_ref && (
        <p className="text-xs text-muted-foreground">
          {t.recommendedActions.adminSourceLabel}: {action.source_ref}
        </p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t.recommendedActions.responsibleActorLabel}
          <input
            type="text"
            value={responsibleActor}
            onChange={(e) => setResponsibleActor(e.target.value)}
            placeholder={t.recommendedActions.adminResponsibleActorPlaceholder}
            className="h-9 w-52 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t.recommendedActions.timeframeLabel}
          <input
            type="text"
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value)}
            placeholder={t.recommendedActions.adminTimeframePlaceholder}
            className="h-9 w-44 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t.recommendedActions.adminMinLevelLabel}
          <select
            value={minLevel}
            onChange={(e) => setMinLevel(e.target.value as HazardLevel | "")}
            className="h-9 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
          >
            <option value="">{t.recommendedActions.adminMinLevelAny}</option>
            {HAZARD_LEVELS.map((level) => (
              <option key={level} value={level}>
                {t.level[level]}
              </option>
            ))}
          </select>
        </label>
        <Button size="sm" className="h-9" disabled={saving} onClick={handleSave}>
          {saving ? t.recommendedActions.adminSaving : t.recommendedActions.adminSave}
        </Button>
        {saved && !saving && (
          <span className="text-xs text-success" role="status">
            {t.recommendedActions.adminSaved}
          </span>
        )}
      </div>
    </div>
  );
}

function RecommendedActionsContent({
  rules,
  actions,
  user,
}: {
  rules: Rule[];
  actions: ActionRow[];
  user: CurrentUser;
}) {
  const { t } = useLanguage();
  const actionsByRule = new Map<string, ActionRow[]>();
  for (const action of actions) {
    const list = actionsByRule.get(action.rule_code) ?? [];
    list.push(action);
    actionsByRule.set(action.rule_code, list);
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href="/admin/hazards"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="truncate font-heading text-lg font-semibold text-foreground">
              {t.recommendedActions.adminTitle}
            </h1>
            <p className="truncate text-xs text-muted-foreground">{t.recommendedActions.adminSubtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/review-queue"
            className="rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.reviewQueue}
          </Link>
          <Link
            href="/admin/ai-logs"
            className="rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.aiLogs}
          </Link>
          <Link
            href="/alerts"
            className="rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.alerts}
          </Link>
          <Link
            href="/admin/outcomes"
            className="rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.outcomes}
          </Link>
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </header>

      <div className="flex flex-col gap-3">
        {rules.map((rule) => (
          <Card key={rule.code} className="gap-2 py-3">
            <CardContent className="flex flex-col gap-1 px-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {rule.code}
                </span>
                <span className="text-sm font-medium text-foreground">{rule.disease}</span>
                <span className="text-xs text-muted-foreground">
                  {rule.hazard === "any" ? "—" : t.hazard[rule.hazard]}
                </span>
              </div>
              <div className="flex flex-col">
                {(actionsByRule.get(rule.code) ?? []).map((action) => (
                  <ActionEditRow key={action.id} action={action} />
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function RecommendedActionsShell(props: { rules: Rule[]; actions: ActionRow[]; user: CurrentUser }) {
  return (
    <LanguageProvider>
      <RecommendedActionsContent {...props} />
    </LanguageProvider>
  );
}

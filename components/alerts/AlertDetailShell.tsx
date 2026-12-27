"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  FileCheck,
  Inbox,
  Send,
  Square,
  type LucideIcon,
} from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { LEVEL_ICONS } from "@/lib/hazard-icons";
import { LEVEL_BADGE_CLASSES, LEVEL_COLORS, type HazardLevel } from "@/lib/hazard-levels";
import { recordAlertEvent } from "@/app/alerts/actions";
import type { AlertEventType } from "@/lib/alerts";
import type { CurrentUser } from "@/lib/auth/types";
import type { Dictionary } from "@/lib/i18n/dictionaries";

type AlertRow = {
  id: string;
  region_id: string;
  disease: string;
  hazard: "drought" | "flood";
  level: HazardLevel;
  window_start: string;
  window_end: string;
  health_risk_id: string | null;
  hazard_state_id: string | null;
  advisory_id: string | null;
  status: AlertEventType;
  status_at: string | null;
  created_at: string;
};

type Region = { id: string; name_so: string; name_en: string } | null;
type HealthRisk = {
  id: string;
  disease: string;
  risk_level: HazardLevel;
  rationale: string;
  cited_rule_codes: string[];
} | null;
type HazardStateInfo = { id: string; confidence: "low" | "medium" | "high" | null; reasoning: string | null } | null;

type EventActor = { role: string; org: string | null };
type EventRow = {
  id: string;
  event_type: AlertEventType;
  actor: string | null;
  comment: string | null;
  recommended_action_id: string | null;
  created_at: string;
  users: EventActor | EventActor[] | null;
};

type RecommendedActionRow = {
  id: string;
  rule_code: string;
  action_text: string;
  responsible_actor: string | null;
  timeframe: string | null;
  min_level: HazardLevel | null;
};

const STATUS_KEYS: Record<AlertEventType, keyof Dictionary["alerts"]> = {
  created: "statusCreated",
  sent: "statusSent",
  received: "statusReceived",
  acknowledged: "statusAcknowledged",
  action_taken: "statusActionTaken",
  outcome_recorded: "statusOutcomeRecorded",
};

const EVENT_ICONS: Record<AlertEventType, LucideIcon> = {
  created: Bell,
  sent: Send,
  received: Inbox,
  acknowledged: CheckCircle2,
  action_taken: ClipboardCheck,
  outcome_recorded: FileCheck,
};

function actorOf(users: EventActor | EventActor[] | null): EventActor | null {
  if (!users) return null;
  return Array.isArray(users) ? users[0] ?? null : users;
}

function EventTimeline({ events }: { events: EventRow[] }) {
  const { lang, t } = useLanguage();

  return (
    <ul className="flex flex-col gap-3">
      {events.map((event) => {
        const Icon = EVENT_ICONS[event.event_type];
        const actor = actorOf(event.users);
        return (
          <li key={event.id} className="flex items-start gap-2">
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="flex flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-1.5 text-sm">
                <span className="font-medium text-foreground">{t.alerts[STATUS_KEYS[event.event_type]]}</span>
                {actor && (
                  <span className="text-xs text-muted-foreground">
                    · {t.alerts.detailEventActorTemplate.replace("{role}", actor.role)}
                  </span>
                )}
                <span className="text-xs text-muted-foreground">
                  ·{" "}
                  {new Date(event.created_at).toLocaleString(lang === "so" ? "so" : "en", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              {event.comment && <p className="text-xs leading-relaxed text-muted-foreground">{event.comment}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function AcknowledgeControl({ alertId }: { alertId: string }) {
  const { t } = useLanguage();
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function handleClick() {
    setPending(true);
    const result = await recordAlertEvent(alertId, "acknowledged", {});
    setPending(false);
    if (result.status === "success") setDone(true);
  }

  return (
    <div className="flex items-center gap-2">
      <Button size="sm" className="h-9" disabled={pending} onClick={handleClick}>
        {pending ? t.alerts.detailAcknowledging : t.alerts.detailAcknowledgeAction}
      </Button>
      {done && (
        <span className="text-xs text-success" role="status">
          {t.alerts.detailAcknowledged}
        </span>
      )}
    </div>
  );
}

function ActionTakenControl({
  alertId,
  recommendedActions,
}: {
  alertId: string;
  recommendedActions: RecommendedActionRow[];
}) {
  const { t } = useLanguage();
  const [comment, setComment] = useState("");
  const [recommendedActionId, setRecommendedActionId] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit() {
    setPending(true);
    const result = await recordAlertEvent(alertId, "action_taken", {
      comment,
      recommendedActionId: recommendedActionId || undefined,
    });
    setPending(false);
    if (result.status === "success") {
      setDone(true);
      setComment("");
      setRecommendedActionId("");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t.alerts.detailCommentLabel}
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t.alerts.detailCommentPlaceholder}
          rows={2}
          className="rounded-md border border-input bg-transparent px-2 py-1.5 text-sm text-foreground"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t.alerts.detailLinkRecommendedActionLabel}
        <select
          value={recommendedActionId}
          onChange={(e) => setRecommendedActionId(e.target.value)}
          className="h-9 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
        >
          <option value="">{t.alerts.detailLinkRecommendedActionNone}</option>
          {recommendedActions.map((action) => (
            <option key={action.id} value={action.id}>
              {action.action_text}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-2">
        <Button size="sm" className="h-9 w-fit" disabled={pending || !comment.trim()} onClick={handleSubmit}>
          {pending ? t.alerts.detailRecordingActionTaken : t.alerts.detailRecordActionTaken}
        </Button>
        {done && (
          <span className="text-xs text-success" role="status">
            {t.alerts.detailActionTakenRecorded}
          </span>
        )}
      </div>
    </div>
  );
}

function OutcomeControl({ alertId }: { alertId: string }) {
  const { t } = useLanguage();
  const [comment, setComment] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit() {
    setPending(true);
    const result = await recordAlertEvent(alertId, "outcome_recorded", { comment });
    setPending(false);
    if (result.status === "success") {
      setDone(true);
      setComment("");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder={t.alerts.detailOutcomePlaceholder}
        rows={2}
        className="rounded-md border border-input bg-transparent px-2 py-1.5 text-sm text-foreground"
      />
      <div className="flex items-center gap-2">
        <Button size="sm" className="h-9 w-fit" disabled={pending || !comment.trim()} onClick={handleSubmit}>
          {pending ? t.alerts.detailRecordingOutcome : t.alerts.detailRecordOutcome}
        </Button>
        {done && (
          <span className="text-xs text-success" role="status">
            {t.alerts.detailOutcomeRecorded}
          </span>
        )}
      </div>
    </div>
  );
}

function AlertDetailContent({
  alert,
  region,
  healthRisk,
  hazardState,
  events,
  recommendedActions,
  user,
}: {
  alert: AlertRow;
  region: Region;
  healthRisk: HealthRisk;
  hazardState: HazardStateInfo;
  events: EventRow[];
  recommendedActions: RecommendedActionRow[];
  user: CurrentUser;
}) {
  const { lang, t } = useLanguage();
  const Icon = LEVEL_ICONS[alert.level];
  const hasDispatchEvent = events.some((e) => e.event_type === "sent" || e.event_type === "received");

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href="/alerts"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="truncate font-heading text-lg font-semibold text-foreground">{t.alerts.detailTitle}</h1>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </header>

      <Card className="gap-2 border-l-4 py-3" style={{ borderLeftColor: LEVEL_COLORS[alert.level] }}>
        <CardContent className="flex flex-col gap-2 px-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-foreground">
              {region ? (lang === "so" ? region.name_so : region.name_en) : alert.region_id}
            </span>
            <Badge variant="secondary" className={`gap-1 py-1 ${LEVEL_BADGE_CLASSES[alert.level]}`}>
              <Icon className="h-3 w-3 shrink-0" aria-hidden />
              {t.hazard[alert.hazard]}: {t.level[alert.level]}
            </Badge>
            <Badge variant={alert.status === "created" ? "outline" : "secondary"}>
              {t.alerts[STATUS_KEYS[alert.status]]}
            </Badge>
          </div>
          <p className="text-sm text-foreground">{alert.disease}</p>
          <p className="text-xs text-muted-foreground">
            {alert.window_start} → {alert.window_end}
          </p>
        </CardContent>
      </Card>

      {!hasDispatchEvent && (
        <p className="rounded-lg border border-border bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          {t.alerts.detailNoChannelNotice}
        </p>
      )}

      {healthRisk && (
        <section>
          <h2 className="mb-2 text-sm font-medium text-muted-foreground">{t.alerts.detailLinkedRiskTitle}</h2>
          <Card className="gap-2 py-3">
            <CardContent className="flex flex-col gap-1.5 px-3 text-xs text-muted-foreground">
              <p className="leading-relaxed">{healthRisk.rationale}</p>
              {hazardState?.reasoning && (
                <p className="leading-relaxed">
                  {t.panel.aiReasoningLabel}
                  {hazardState.confidence ? ` (${t.panel.confidence}: ${hazardState.confidence})` : ""}:{" "}
                  {hazardState.reasoning}
                </p>
              )}
              {healthRisk.cited_rule_codes.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {healthRisk.cited_rule_codes.map((code) => (
                    <span
                      key={code}
                      className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                    >
                      {code}
                    </span>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">
          {t.alerts.detailRecommendedActionsTitle}
        </h2>
        {recommendedActions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.recommendedActions.empty}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {recommendedActions.map((action) => (
              <li key={action.id} className="flex items-start gap-1.5">
                <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs leading-snug text-foreground">{action.action_text}</span>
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
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">{t.alerts.detailTimelineTitle}</h2>
        <EventTimeline events={events} />
      </section>

      <section className="flex flex-col gap-4 border-t border-border pt-3">
        <AcknowledgeControl alertId={alert.id} />
        <ActionTakenControl alertId={alert.id} recommendedActions={recommendedActions} />
        <OutcomeControl alertId={alert.id} />
      </section>

      <Link
        href="/alerts"
        className="w-fit text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {t.alerts.detailBackToList}
      </Link>
    </div>
  );
}

export function AlertDetailShell(props: {
  alert: AlertRow;
  region: Region;
  healthRisk: HealthRisk;
  hazardState: HazardStateInfo;
  events: EventRow[];
  recommendedActions: RecommendedActionRow[];
  user: CurrentUser;
}) {
  return (
    <LanguageProvider>
      <AlertDetailContent {...props} />
    </LanguageProvider>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { LEVEL_ICONS } from "@/lib/hazard-icons";
import {
  LEVEL_BADGE_CLASSES,
  type HazardLevel,
  type HazardType,
} from "@/lib/hazard-levels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { HazardForm } from "./HazardForm";
import { ReviewDetailsPanel } from "./ReviewDetailsPanel";
import { reviewHazardStates, type ReviewDecision } from "@/app/admin/hazards/actions";
import type { CurrentUser } from "@/lib/auth/types";
import type { ReviewDetails } from "@/lib/reviewDetails";

type Woreda = { id: string; name_so: string; name_en: string };

type HazardStateRow = {
  id: string;
  region_id: string;
  hazard: HazardType;
  level: HazardLevel;
  confidence: "low" | "medium" | "high" | null;
  reasoning: string | null;
  source: string;
  valid_from: string;
  needs_review: boolean;
  review_decision: "confirmed" | "rejected" | "superseded" | null;
  review_flag: "stale_forecast" | null;
};

/**
 * P0-1: the admin panel could list needs_review rows but had no way to act
 * on one. Pending = needs_review AND never decided; a rejected row keeps
 * needs_review = true (stays hidden) but is no longer "pending" -- it's a
 * decision, not a gap.
 */
function NeedsReviewSection({
  rows,
  details,
  woredaById,
}: {
  rows: HazardStateRow[];
  /** Null when they could not be loaded: nothing can be confirmed then. */
  details: ReviewDetails | null;
  woredaById: Map<string, Woreda>;
}) {
  const { lang, t } = useLanguage();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  async function handleDecision(ids: string[], decision: ReviewDecision) {
    setPendingIds((prev) => new Set([...prev, ...ids]));
    setMessage(null);

    const result = await reviewHazardStates(ids, decision);

    setPendingIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });

    if (result.status === "error") {
      setMessage({ kind: "error", text: result.message });
      return;
    }

    setSelected((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });
    setMessage({
      kind: "success",
      text: decision === "confirmed" ? t.admin.reviewConfirmedMessage : t.admin.reviewRejectedMessage,
    });
  }

  if (rows.length === 0) {
    return (
      <section>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">{t.admin.needsReviewTitle}</h2>
        <p className="text-sm text-muted-foreground">{t.admin.needsReviewEmpty}</p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">
          {t.admin.needsReviewTitle} ({rows.length})
        </h2>
        {selected.size > 0 && (
          <Button
            size="sm"
            className="h-9"
            disabled={pendingIds.size > 0 || !details}
            onClick={() => handleDecision([...selected], "confirmed")}
          >
            {t.admin.confirmSelected} ({selected.size})
          </Button>
        )}
      </div>

      {message && (
        <p
          className={`text-sm ${message.kind === "error" ? "text-destructive" : "text-success"}`}
          role={message.kind === "error" ? "alert" : "status"}
        >
          {message.text}
        </p>
      )}

      {!details && (
        <p role="alert" className="rounded-lg border border-destructive/50 p-3 text-sm text-destructive">
          {t.admin.detailsLoadError}
        </p>
      )}

      <div className="flex flex-col gap-2">
        {rows.map((row) => {
          const detail = details?.byHazardId[row.id];
          const woreda = woredaById.get(row.region_id);
          const Icon = LEVEL_ICONS[row.level];
          const isRowPending = pendingIds.has(row.id);
          return (
            <Card key={row.id} className="gap-2 py-3 shadow-sm">
              <CardContent className="flex flex-col gap-2 px-3">
                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={selected.has(row.id)}
                    onChange={(e) => {
                      setSelected((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.add(row.id);
                        else next.delete(row.id);
                        return next;
                      });
                    }}
                    aria-label={t.admin.selectRow}
                    className="mt-1 h-4 w-4 shrink-0 accent-primary"
                  />
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {woreda ? (lang === "so" ? woreda.name_so : woreda.name_en) : row.region_id}
                    </span>
                    <Badge variant="secondary" className={`gap-1 py-1 ${LEVEL_BADGE_CLASSES[row.level]}`}>
                      <Icon className="h-3 w-3 shrink-0" aria-hidden />
                      {t.hazard[row.hazard]}: {t.level[row.level]}
                    </Badge>
                    {row.confidence && (
                      <span className="text-xs text-muted-foreground">
                        {t.panel.confidence}: {row.confidence}
                      </span>
                    )}
                  </div>
                </div>
                {row.review_flag === "stale_forecast" && (
                  <div className="ml-6 rounded-md border border-amber-600/40 bg-amber-100 px-2 py-1.5 text-xs text-amber-950 dark:bg-amber-950 dark:text-amber-200">
                    <p className="flex items-center gap-1 font-medium">
                      <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      {t.admin.staleForecastFlag}
                    </p>
                    <p>{t.admin.staleForecastNote}</p>
                  </div>
                )}
                {row.reasoning && (
                  <p className="pl-6 text-xs leading-relaxed text-muted-foreground">{row.reasoning}</p>
                )}
                {details && detail && (
                  <div className="pl-6">
                    <ReviewDetailsPanel detail={detail} rules={details.rules} actions={details.actions} />
                  </div>
                )}
                <div className="flex gap-2 pl-6">
                  <Button
                    size="sm"
                    className="h-9"
                    disabled={isRowPending || !detail}
                    onClick={() => handleDecision([row.id], "confirmed")}
                  >
                    {isRowPending ? t.admin.confirming : t.admin.confirmAction}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-9"
                    disabled={isRowPending}
                    onClick={() => handleDecision([row.id], "rejected")}
                  >
                    {isRowPending ? t.admin.rejecting : t.admin.rejectAction}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

function AdminContent({
  woredas,
  hazardStates,
  loadFailed,
  reviewDetails,
  user,
  reviewQueuePendingCount,
}: {
  woredas: Woreda[];
  hazardStates: HazardStateRow[];
  loadFailed: boolean;
  reviewDetails: ReviewDetails | null;
  user: CurrentUser;
  reviewQueuePendingCount: number;
}) {
  const { lang, t } = useLanguage();
  const woredaById = new Map(woredas.map((w) => [w.id, w]));
  const needsReviewRows = hazardStates.filter((r) => r.needs_review && !r.review_decision);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href="/dashboard"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="truncate font-heading text-lg font-semibold text-foreground">{t.admin.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
          {user.role === "admin" && (
            <Link
              href="/admin/review-queue"
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t.nav.reviewQueue}
              {reviewQueuePendingCount > 0 && (
                <Badge variant="destructive" className="h-5 min-w-5 justify-center px-1">
                  {reviewQueuePendingCount}
                </Badge>
              )}
            </Link>
          )}
          {user.role === "admin" && (
            <Link
              href="/admin/ai-logs"
              className="rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t.nav.aiLogs}
            </Link>
          )}
          {user.role === "admin" && (
            <Link
              href="/admin/actions"
              className="rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t.nav.actions}
            </Link>
          )}
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </header>

      {user.role === "admin" && <HazardForm woredas={woredas} />}

      {loadFailed && (
        <p role="alert" className="rounded-lg border border-destructive/50 p-3 text-sm text-destructive">
          {t.admin.loadError}
        </p>
      )}

      <NeedsReviewSection rows={needsReviewRows} details={reviewDetails} woredaById={woredaById} />

      <section>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">
          {t.admin.currentStateTitle}
        </h2>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t.admin.tableRegion}</th>
                <th className="px-3 py-2 font-medium">{t.admin.tableHazard}</th>
                <th className="px-3 py-2 font-medium">{t.admin.tableLevel}</th>
                <th className="px-3 py-2 font-medium">{t.admin.tableSource}</th>
                <th className="px-3 py-2 font-medium">{t.admin.tableValidFrom}</th>
                <th className="px-3 py-2 font-medium">{t.admin.tableDecision}</th>
              </tr>
            </thead>
            <tbody>
              {hazardStates.map((row) => {
                const woreda = woredaById.get(row.region_id);
                return (
                  <tr key={row.id} className="border-t border-border">
                    <td className="px-3 py-2 text-foreground">
                      {woreda ? (lang === "so" ? woreda.name_so : woreda.name_en) : row.region_id}
                    </td>
                    <td className="px-3 py-2 text-foreground">{t.hazard[row.hazard]}</td>
                    <td className="px-3 py-2">
                      <Badge variant="secondary" className={LEVEL_BADGE_CLASSES[row.level]}>
                        {t.level[row.level]}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{row.source}</td>
                    <td className="px-3 py-2 text-muted-foreground">{row.valid_from.slice(0, 10)}</td>
                    <td className="px-3 py-2">
                      {row.review_decision === "confirmed" ? (
                        <span className="text-xs text-success">{t.admin.decisionConfirmed}</span>
                      ) : row.review_decision === "rejected" ? (
                        <span className="text-xs text-destructive">{t.admin.decisionRejected}</span>
                      ) : row.review_decision === "superseded" ? (
                        <span className="text-xs text-muted-foreground">{t.admin.decisionSuperseded}</span>
                      ) : row.needs_review ? (
                        <TriangleAlert
                          className="h-4 w-4 text-destructive"
                          aria-label={t.admin.tableNeedsReview}
                        />
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function AdminHazardsShell(props: {
  woredas: Woreda[];
  hazardStates: HazardStateRow[];
  loadFailed: boolean;
  reviewDetails: ReviewDetails | null;
  user: CurrentUser;
  reviewQueuePendingCount: number;
}) {
  return (
    <LanguageProvider>
      <AdminContent {...props} />
    </LanguageProvider>
  );
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronDown, ChevronUp } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { resolveReviewQueueItem, type ReviewQueueResolution } from "@/app/admin/review-queue/actions";
import type { CurrentUser } from "@/lib/auth/types";

type ReviewQueueStage = "interpret" | "anticipate" | "advisor" | "advisory" | "outlook";
type ReviewQueueStatus = "pending" | "resolved" | "dismissed";

type ReviewQueueRow = {
  id: string;
  stage: ReviewQueueStage;
  region_id: string | null;
  reason: string;
  payload: unknown;
  status: ReviewQueueStatus;
  resolved_by: string | null;
  resolved_at: string | null;
  resolution_reason: "superseded" | null;
  created_at: string;
};

type Region = { id: string; name_so: string; name_en: string };

function StatusBadge({ status }: { status: ReviewQueueStatus }) {
  const { t } = useLanguage();
  if (status === "pending") {
    return <Badge variant="destructive">{t.reviewQueue.statusPending}</Badge>;
  }
  if (status === "resolved") {
    return <Badge variant="secondary">{t.reviewQueue.statusResolved}</Badge>;
  }
  return <Badge variant="outline">{t.reviewQueue.statusDismissed}</Badge>;
}

function ReviewQueueRowCard({
  row,
  region,
}: {
  row: ReviewQueueRow;
  region: Region | undefined;
}) {
  const { lang, t } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleResolution(resolution: ReviewQueueResolution) {
    setPending(true);
    setMessage(null);
    const result = await resolveReviewQueueItem(row.id, resolution);
    setPending(false);
    if (result.status === "error") {
      setMessage(result.message);
      return;
    }
    setMessage(
      resolution === "resolved" ? t.reviewQueue.resolvedMessage : t.reviewQueue.dismissedMessage,
    );
  }

  return (
    <Card className="gap-2 py-3 shadow-sm">
      <CardContent className="flex flex-col gap-2 px-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{t.reviewQueue[row.stage] ?? row.stage}</Badge>
          <span className="text-sm font-medium text-foreground">
            {region ? (lang === "so" ? region.name_so : region.name_en) : row.region_id ?? "—"}
          </span>
          <StatusBadge status={row.status} />
          <span className="text-xs text-muted-foreground">
            {new Date(row.created_at).toLocaleString(lang === "so" ? "so" : "en", {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          </span>
        </div>

        <p className="text-sm text-foreground">{row.reason}</p>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex w-fit items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {expanded ? (
            <>
              <ChevronUp className="h-3 w-3" aria-hidden />
              {t.reviewQueue.hidePayload}
            </>
          ) : (
            <>
              <ChevronDown className="h-3 w-3" aria-hidden />
              {t.reviewQueue.viewPayload}
            </>
          )}
        </button>

        {expanded && (
          <pre className="max-h-64 overflow-auto rounded-md bg-muted p-2 text-xs text-muted-foreground">
            {JSON.stringify(row.payload, null, 2)}
          </pre>
        )}

        {message && (
          <p className="text-sm text-muted-foreground" role="status">
            {message}
          </p>
        )}

        {row.status === "pending" && (
          <div className="flex gap-2">
            <Button size="sm" className="h-9" disabled={pending} onClick={() => handleResolution("resolved")}>
              {t.reviewQueue.resolveAction}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-9"
              disabled={pending}
              onClick={() => handleResolution("dismissed")}
            >
              {t.reviewQueue.dismissAction}
            </Button>
          </div>
        )}

        {row.resolution_reason === "superseded" && (
          <p className="text-xs text-muted-foreground">{t.reviewQueue.supersededReason}</p>
        )}

        {row.status !== "pending" && row.resolved_at && (
          <p className="text-xs text-muted-foreground">
            {new Date(row.resolved_at).toLocaleString(lang === "so" ? "so" : "en", {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function ReviewQueueContent({
  rows,
  regions,
  decidedLimit,
  user,
}: {
  rows: ReviewQueueRow[];
  regions: Region[];
  decidedLimit: number;
  user: CurrentUser;
}) {
  const { t } = useLanguage();
  const regionById = new Map(regions.map((r) => [r.id, r]));
  const [stageFilter, setStageFilter] = useState<ReviewQueueStage | "all">("all");
  const [dateFilter, setDateFilter] = useState("");

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      if (stageFilter !== "all" && row.stage !== stageFilter) return false;
      if (dateFilter && row.created_at.slice(0, 10) !== dateFilter) return false;
      return true;
    });
  }, [rows, stageFilter, dateFilter]);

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
              {t.reviewQueue.title}
            </h1>
            <p className="truncate text-xs text-muted-foreground">{t.reviewQueue.subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/ai-logs"
            className="rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.aiLogs}
          </Link>
          <Link
            href="/admin/actions"
            className="rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.actions}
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

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t.reviewQueue.filterStage}
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as ReviewQueueStage | "all")}
            className="h-9 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
          >
            <option value="all">{t.reviewQueue.filterAllStages}</option>
            <option value="interpret">{t.reviewQueue.interpret}</option>
            <option value="anticipate">{t.reviewQueue.anticipate}</option>
            <option value="advisor">{t.reviewQueue.advisor}</option>
            <option value="advisory">{t.reviewQueue.advisory}</option>
            <option value="outlook">{t.reviewQueue.outlook}</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t.reviewQueue.filterDate}
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
          />
        </label>
      </div>

      <p className="text-xs text-muted-foreground">
        {t.reviewQueue.decidedLimitNote.replace("{count}", String(decidedLimit))}
      </p>

      {filteredRows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.reviewQueue.empty}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {filteredRows.map((row) => (
            <ReviewQueueRowCard key={row.id} row={row} region={row.region_id ? regionById.get(row.region_id) : undefined} />
          ))}
        </div>
      )}
    </div>
  );
}

export function ReviewQueueShell(props: {
  rows: ReviewQueueRow[];
  regions: Region[];
  decidedLimit: number;
  user: CurrentUser;
}) {
  return (
    <LanguageProvider>
      <ReviewQueueContent {...props} />
    </LanguageProvider>
  );
}

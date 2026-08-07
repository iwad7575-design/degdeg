"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Badge } from "@/components/ui/badge";
import type { CurrentUser } from "@/lib/auth/types";
import type { AIStage, ValidationResult } from "@/lib/ai/log";
import type { Dictionary } from "@/lib/i18n/dictionaries";

type AiLogRow = {
  id: string;
  stage: AIStage;
  region_id: string | null;
  model: string;
  validation_result: ValidationResult;
  error: string | null;
  created_at: string;
};

type Woreda = { id: string; name_so: string; name_en: string };

type Filters = { stage?: string; region?: string; result?: string; date?: string };

const RESULT_KEYS: Record<ValidationResult, keyof Dictionary["aiLogs"]> = {
  valid: "resultValid",
  invalid: "resultInvalid",
  retry_valid: "resultRetryValid",
  retry_invalid: "resultRetryInvalid",
  escalated: "resultEscalated",
  refused_no_sources: "resultRefusedNoSources",
  refused_dosing_question: "resultRefusedDosingQuestion",
};

const RESULT_VARIANT: Record<ValidationResult, "secondary" | "destructive" | "outline"> = {
  valid: "secondary",
  invalid: "destructive",
  retry_valid: "secondary",
  retry_invalid: "destructive",
  escalated: "destructive",
  refused_no_sources: "outline",
  refused_dosing_question: "outline",
};

function buildQuery(filters: Filters, page: number): string {
  const params = new URLSearchParams();
  if (filters.stage) params.set("stage", filters.stage);
  if (filters.region) params.set("region", filters.region);
  if (filters.result) params.set("result", filters.result);
  if (filters.date) params.set("date", filters.date);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

function AiLogsContent({
  rows,
  woredas,
  user,
  page,
  totalPages,
  filters,
}: {
  rows: AiLogRow[];
  woredas: Woreda[];
  user: CurrentUser;
  page: number;
  totalPages: number;
  filters: Filters;
}) {
  const { lang, t } = useLanguage();
  const woredaById = new Map(woredas.map((w) => [w.id, w]));

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4">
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
            <h1 className="truncate font-heading text-lg font-semibold text-foreground">{t.aiLogs.title}</h1>
            <p className="truncate text-xs text-muted-foreground">{t.aiLogs.subtitle}</p>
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

      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm text-muted-foreground">
          {t.aiLogs.filterStage}
          <select
            name="stage"
            defaultValue={filters.stage ?? ""}
            className="h-9 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
          >
            <option value="">{t.aiLogs.filterAllStages}</option>
            <option value="interpret">{t.reviewQueue.interpret}</option>
            <option value="anticipate">{t.reviewQueue.anticipate}</option>
            <option value="advisor">{t.reviewQueue.advisor}</option>
            <option value="advisory">{t.reviewQueue.advisory}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted-foreground">
          {t.aiLogs.filterRegion}
          <select
            name="region"
            defaultValue={filters.region ?? ""}
            className="h-9 max-w-40 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
          >
            <option value="">{t.aiLogs.filterAllRegions}</option>
            {woredas.map((w) => (
              <option key={w.id} value={w.id}>
                {lang === "so" ? w.name_so : w.name_en}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted-foreground">
          {t.aiLogs.filterResult}
          <select
            name="result"
            defaultValue={filters.result ?? ""}
            className="h-9 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
          >
            <option value="">{t.aiLogs.filterAllResults}</option>
            {(Object.keys(RESULT_KEYS) as ValidationResult[]).map((r) => (
              <option key={r} value={r}>
                {t.aiLogs[RESULT_KEYS[r]]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted-foreground">
          {t.aiLogs.filterDate}
          <input
            type="date"
            name="date"
            defaultValue={filters.date ?? ""}
            className="h-9 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
          />
        </label>
        <button
          type="submit"
          className="h-9 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t.aiLogs.applyFilters}
        </button>
      </form>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.aiLogs.empty}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t.aiLogs.tableStage}</th>
                <th className="px-3 py-2 font-medium">{t.aiLogs.tableRegion}</th>
                <th className="px-3 py-2 font-medium">{t.aiLogs.tableModel}</th>
                <th className="px-3 py-2 font-medium">{t.aiLogs.tableTimestamp}</th>
                <th className="px-3 py-2 font-medium">{t.aiLogs.tableResult}</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const woreda = row.region_id ? woredaById.get(row.region_id) : undefined;
                return (
                  <tr key={row.id} className="border-t border-border">
                    <td className="px-3 py-2 text-foreground">{t.reviewQueue[row.stage] ?? row.stage}</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {woreda ? (lang === "so" ? woreda.name_so : woreda.name_en) : row.region_id ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{row.model}</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {new Date(row.created_at).toLocaleString(lang === "so" ? "so" : "en", {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant={RESULT_VARIANT[row.validation_result]}>
                        {t.aiLogs[RESULT_KEYS[row.validation_result]]}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Link
                        href={`/admin/ai-logs/${row.id}`}
                        className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {t.aiLogs.viewDetail}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          {t.aiLogs.pageInfoTemplate.replace("{page}", String(page)).replace("{total}", String(totalPages))}
        </span>
        <div className="flex gap-2">
          <Link
            href={page > 1 ? `/admin/ai-logs${buildQuery(filters, page - 1)}` : "#"}
            aria-disabled={page <= 1}
            className={`rounded-md border border-border px-3 py-1.5 text-sm ${
              page <= 1
                ? "pointer-events-none text-muted-foreground/50"
                : "text-foreground hover:bg-muted"
            }`}
          >
            {t.aiLogs.pagePrev}
          </Link>
          <Link
            href={page < totalPages ? `/admin/ai-logs${buildQuery(filters, page + 1)}` : "#"}
            aria-disabled={page >= totalPages}
            className={`rounded-md border border-border px-3 py-1.5 text-sm ${
              page >= totalPages
                ? "pointer-events-none text-muted-foreground/50"
                : "text-foreground hover:bg-muted"
            }`}
          >
            {t.aiLogs.pageNext}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function AiLogsShell(props: {
  rows: AiLogRow[];
  woredas: Woreda[];
  user: CurrentUser;
  page: number;
  totalPages: number;
  filters: Filters;
}) {
  return (
    <LanguageProvider>
      <AiLogsContent {...props} />
    </LanguageProvider>
  );
}

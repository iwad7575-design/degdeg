"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Badge } from "@/components/ui/badge";
import type { CurrentUser } from "@/lib/auth/types";
import type { AIStage, ValidationResult } from "@/lib/ai/log";

type AiLogFullRow = {
  id: string;
  stage: AIStage;
  region_id: string | null;
  model: string;
  prompt: string;
  raw_response: string | null;
  validation_result: ValidationResult;
  error: string | null;
  created_at: string;
};

type Region = { id: string; name_so: string; name_en: string } | null;

function AiLogDetailContent({
  row,
  region,
  user,
}: {
  row: AiLogFullRow;
  region: Region;
  user: CurrentUser;
}) {
  const { lang, t } = useLanguage();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href="/admin/ai-logs"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="truncate font-heading text-lg font-semibold text-foreground">
            {t.aiLogs.detailTitle}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{t.reviewQueue[row.stage] ?? row.stage}</Badge>
        <span className="text-sm text-foreground">
          {region ? (lang === "so" ? region.name_so : region.name_en) : row.region_id ?? "—"}
        </span>
        <span className="text-xs text-muted-foreground">{row.model}</span>
        <span className="text-xs text-muted-foreground">
          {new Date(row.created_at).toLocaleString(lang === "so" ? "so" : "en", {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}
        </span>
      </div>

      <section>
        <h2 className="mb-1 text-sm font-medium text-muted-foreground">{t.aiLogs.detailPrompt}</h2>
        <pre className="max-h-96 overflow-auto rounded-md bg-muted p-3 text-xs text-foreground whitespace-pre-wrap">
          {row.prompt}
        </pre>
      </section>

      <section>
        <h2 className="mb-1 text-sm font-medium text-muted-foreground">{t.aiLogs.detailRawResponse}</h2>
        <pre className="max-h-96 overflow-auto rounded-md bg-muted p-3 text-xs text-foreground whitespace-pre-wrap">
          {row.raw_response ?? t.aiLogs.detailNoRawResponse}
        </pre>
      </section>

      <section>
        <h2 className="mb-1 text-sm font-medium text-muted-foreground">{t.aiLogs.detailError}</h2>
        <p className="text-sm text-muted-foreground">{row.error ?? t.aiLogs.detailNoError}</p>
      </section>

      <Link
        href="/admin/ai-logs"
        className="w-fit text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {t.aiLogs.backToList}
      </Link>
    </div>
  );
}

export function AiLogDetail(props: { row: AiLogFullRow; region: Region; user: CurrentUser }) {
  return (
    <LanguageProvider>
      <AiLogDetailContent {...props} />
    </LanguageProvider>
  );
}

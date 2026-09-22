"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, FileEdit } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  generateAdvisoryForRegion,
  getLatestAdvisoryBatch,
  approveAdvisoryBatch,
  type AdvisoryRow,
} from "@/app/advisories/actions";
import type { AdvisoryFormat, AdvisoryLang } from "@/lib/ai/advisory";
import type { CurrentUser } from "@/lib/auth/types";

type Woreda = { id: string; name_so: string; name_en: string };

const FORMATS: AdvisoryFormat[] = ["whatsapp", "radio", "memo"];
const LANGS: AdvisoryLang[] = ["so", "en"];

function AdvisoriesContent({ woredas, user }: { woredas: Woreda[]; user: CurrentUser }) {
  const { lang, t } = useLanguage();
  const [regionId, setRegionId] = useState<string>(woredas[0]?.id ?? "");
  const [rows, setRows] = useState<AdvisoryRow[]>([]);
  const [format, setFormat] = useState<AdvisoryFormat>("whatsapp");
  const [loadingBatch, setLoadingBatch] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [approving, setApproving] = useState(false);
  const [approverName, setApproverName] = useState("");
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isAdmin = user.role === "admin";
  // health_officer's write access (via advisories_health_officer_approve, MS2)
  // is region-scoped; admin's is unrestricted.
  const canApproveSelectedRegion = isAdmin || user.regionId === regionId;

  const sortedWoredas = useMemo(
    () =>
      [...woredas].sort((a, b) =>
        (lang === "so" ? a.name_so : a.name_en).localeCompare(lang === "so" ? b.name_so : b.name_en),
      ),
    [woredas, lang],
  );

  useEffect(() => {
    if (!regionId) return;
    let cancelled = false;
    setLoadingBatch(true);
    getLatestAdvisoryBatch(regionId).then((batch) => {
      if (!cancelled) {
        setRows(batch);
        setLoadingBatch(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [regionId]);

  const isDraft = rows.length > 0 && rows.every((r) => !r.published_at);
  const isPublished = rows.length > 0 && rows.every((r) => r.published_at);

  async function handleGenerate() {
    const region = woredas.find((w) => w.id === regionId);
    if (!region) return;

    setGenerating(true);
    setMessage(null);
    const result = await generateAdvisoryForRegion(regionId, region.name_en);
    setGenerating(false);

    if (result.status === "ok") {
      setRows(result.rows);
      setApproverName("");
    } else if (result.status === "no_data") {
      setMessage({ kind: "error", text: t.advisories.noData });
    } else if (result.status === "escalated") {
      setMessage({ kind: "error", text: t.advisories.escalated });
    } else if (result.status === "rules_pending_codesign") {
      setMessage({ kind: "error", text: t.advisories.rulesPendingCodesign });
    } else {
      setMessage({ kind: "error", text: result.message });
    }
  }

  async function handleApprove() {
    if (rows.length === 0) return;
    setApproving(true);
    setMessage(null);
    const result = await approveAdvisoryBatch(regionId, rows[0].created_at, approverName);
    setApproving(false);

    if (result.status === "ok") {
      setMessage({ kind: "success", text: t.advisories.approveSuccess });
      const refreshed = await getLatestAdvisoryBatch(regionId);
      setRows(refreshed);
    } else {
      setMessage({ kind: "error", text: result.message });
    }
  }

  async function handleCopy(id: string, content: string) {
    await navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId((current) => (current === id ? null : current)), 2000);
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href="/dashboard"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label={t.panel.close}
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate font-heading text-lg font-semibold text-foreground">
              {t.advisories.title}
            </h1>
            <p className="truncate text-xs text-muted-foreground">{t.advisories.subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </header>

      <Link
        href="/frameworks"
        className="w-fit text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {t.advisories.frameworkFraming}
      </Link>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1.5">
          <label htmlFor="region" className="text-sm font-medium text-foreground">
            {t.advisories.selectRegion}
          </label>
          <select
            id="region"
            value={regionId}
            onChange={(e) => {
              setRegionId(e.target.value);
              setMessage(null);
            }}
            className="h-11 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring/50"
          >
            {sortedWoredas.map((w) => (
              <option key={w.id} value={w.id}>
                {lang === "so" ? w.name_so : w.name_en}
              </option>
            ))}
          </select>
        </div>
        {isAdmin && (
          <Button className="h-11" onClick={handleGenerate} disabled={generating || !regionId}>
            {generating
              ? t.advisories.generating
              : rows.length > 0
                ? t.advisories.regenerate
                : t.advisories.generate}
          </Button>
        )}
      </div>

      {!isAdmin && <p className="text-xs text-muted-foreground">{t.advisories.generateAdminOnly}</p>}

      {message && (
        <p
          className={`text-sm ${message.kind === "error" ? "text-destructive" : "text-success"}`}
          role={message.kind === "error" ? "alert" : "status"}
        >
          {message.text}
        </p>
      )}

      {loadingBatch ? (
        <p className="text-sm text-muted-foreground">...</p>
      ) : rows.length > 0 ? (
        <>
          {isPublished ? (
            <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2.5 text-sm font-medium text-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
              {t.advisories.publishedBanner}
            </div>
          ) : isDraft ? (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted px-3 py-2.5 text-sm font-medium text-muted-foreground">
              <FileEdit className="h-4 w-4 shrink-0" aria-hidden />
              {t.advisories.draftBanner}
            </div>
          ) : null}

          <Tabs value={format} onValueChange={(v) => setFormat(v as AdvisoryFormat)}>
            <TabsList>
              <TabsTrigger value="whatsapp">{t.advisories.formatWhatsapp}</TabsTrigger>
              <TabsTrigger value="radio">{t.advisories.formatRadio}</TabsTrigger>
              <TabsTrigger value="memo">{t.advisories.formatMemo}</TabsTrigger>
            </TabsList>

            {FORMATS.map((f) => (
              <TabsContent key={f} value={f} className="flex flex-col gap-3">
                {LANGS.map((l) => {
                  const row = rows.find((r) => r.audience === f && r.lang === l);
                  if (!row) return null;
                  return (
                    <Card key={row.id}>
                      <CardContent className="flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium uppercase text-muted-foreground">
                            {l === "so" ? "Soomaali" : "English"}
                          </span>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleCopy(row.id, row.content)}
                            >
                              {copiedId === row.id ? t.advisories.linkCopied : t.advisories.copyLink}
                            </Button>
                            {row.published_at && (
                              <Link
                                href={`/a/${row.id}`}
                                className="text-xs font-medium text-primary underline"
                              >
                                {t.advisories.viewPublicPage}
                              </Link>
                            )}
                          </div>
                        </div>
                        <p className="whitespace-pre-wrap text-sm">{row.content}</p>
                      </CardContent>
                    </Card>
                  );
                })}
              </TabsContent>
            ))}
          </Tabs>

          {isDraft && !isAdmin && user.regionId === null ? (
            <p className="text-sm text-muted-foreground">{t.advisories.noRegionAssigned}</p>
          ) : isDraft && !canApproveSelectedRegion ? (
            <p className="text-sm text-muted-foreground">{t.advisories.approveWrongRegion}</p>
          ) : (
            isDraft && (
              <Card className="border-brand-accent/40 bg-accent/20 shadow-sm">
                <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex flex-1 flex-col gap-1.5">
                    <label htmlFor="approverName" className="text-sm font-medium text-foreground">
                      {t.advisories.approverNameLabel}
                    </label>
                    <Input
                      id="approverName"
                      value={approverName}
                      onChange={(e) => setApproverName(e.target.value)}
                      placeholder={t.advisories.approverNamePlaceholder}
                    />
                  </div>
                  <Button
                    size="lg"
                    className="h-11"
                    onClick={handleApprove}
                    disabled={approving || !approverName.trim()}
                  >
                    {approving ? t.advisories.approving : t.advisories.approveButton}
                  </Button>
                </CardContent>
              </Card>
            )
          )}
        </>
      ) : null}
    </div>
  );
}

export function AdvisoriesShell({ woredas, user }: { woredas: Woreda[]; user: CurrentUser }) {
  return (
    <LanguageProvider>
      <AdvisoriesContent woredas={woredas} user={user} />
    </LanguageProvider>
  );
}

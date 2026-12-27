"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, FileEdit } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { contentLanguage, showsEnglishContentNote } from "@/lib/i18n/dictionaries";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HAZARD_LEVELS, LEVEL_BADGE_CLASSES } from "@/lib/hazard-levels";
import { formatLongDate } from "@/lib/i18n/formatDate";
import {
  generateOutlookForCurrentPeriod,
  approveOutlook,
  type WeeklyOutlookRow,
} from "@/app/outlook/actions";
import { heldNote } from "@/lib/ai/heldNote";
import type { OutlookFormat, OutlookLang } from "@/lib/ai/outlook";
import type { CurrentUser } from "@/lib/auth/types";

const FORMATS: OutlookFormat[] = ["whatsapp", "radio", "memo"];
const LANGS: OutlookLang[] = ["so", "en"];

function OutlookDetail({ outlook, user, onApproved }: { outlook: WeeklyOutlookRow; user: CurrentUser; onApproved: (row: WeeklyOutlookRow) => void }) {
  const { lang, t } = useLanguage();
  const [format, setFormat] = useState<OutlookFormat>("memo");
  const [approving, setApproving] = useState(false);
  const [approverName, setApproverName] = useState("");
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const canApprove = user.role === "admin" || user.role === "health_officer";
  const facts = outlook.facts;
  // Outlooks from before 27 December 2026 have no count.
  const held = heldNote(facts.heldWarnings ?? 0);

  async function handleApprove() {
    setApproving(true);
    setMessage(null);
    const result = await approveOutlook(outlook.id, approverName);
    setApproving(false);
    if (result.status === "ok") {
      setMessage({ kind: "success", text: t.outlook.approveSuccess });
      onApproved({ ...outlook, published_at: new Date().toISOString(), approved_by_name: approverName.trim() });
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
    <div className="flex flex-col gap-4">
      {outlook.published_at ? (
        <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2.5 text-sm font-medium text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
          {t.outlook.publishedBanner}
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted px-3 py-2.5 text-sm font-medium text-muted-foreground">
          <FileEdit className="h-4 w-4 shrink-0" aria-hidden />
          {t.outlook.draftBanner}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {t.outlook.periodTemplate.replace("{start}", formatLongDate(facts.periodStart, lang)).replace("{end}", formatLongDate(facts.periodEnd, lang))}
          {" — "}
          {t.outlook.totalWoredasTemplate.replace("{count}", String(facts.totalWoredas))}
        </p>
        {outlook.published_at && (
          <Link href={`/o/${outlook.id}`} className="text-xs font-medium text-primary underline underline-offset-2">
            {t.outlook.viewPublicPage}
          </Link>
        )}
      </div>

      {/* Regional hazard picture -- deterministic counts, rendered directly, never re-derived from the narrative. */}
      <Card>
        <CardContent className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-foreground">{t.outlook.hazardPictureTitle}</h2>
          {(["drought", "flood"] as const).map((hazard) => {
            const counts = hazard === "drought" ? facts.droughtLevelCounts : facts.floodLevelCounts;
            return (
              <div key={hazard} className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-medium text-foreground">{t.hazard[hazard]}:</span>
                {HAZARD_LEVELS.map((level) => {
                  const count = counts.find((c) => c.level === level)?.count ?? 0;
                  if (count === 0) return null;
                  return (
                    <span key={level} className={`rounded px-1.5 py-0.5 font-medium ${LEVEL_BADGE_CLASSES[level]}`}>
                      {t.level[level]}: {count}
                    </span>
                  );
                })}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Highest-risk woredas */}
      <Card>
        <CardContent className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-foreground">{t.outlook.highestRiskTitle}</h2>
            {held && <p className="text-xs font-medium text-foreground">{held[contentLanguage(lang)]}</p>}
          {facts.highestRiskWoredas.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t.outlook.noHighestRisk}</p>
          ) : (
            <ul className="flex flex-col gap-1 text-xs">
              {facts.highestRiskWoredas.map((w, i) => (
                <li key={i} className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-foreground">{w.regionNameEn}</span>
                  {w.zoneNameEn && <span className="text-muted-foreground">({w.zoneNameEn})</span>}
                  {w.droughtLevel && (
                    <span className={`rounded px-1.5 py-0.5 font-medium ${LEVEL_BADGE_CLASSES[w.droughtLevel]}`}>
                      {t.hazard.drought}: {t.level[w.droughtLevel]}
                    </span>
                  )}
                  {w.floodLevel && (
                    <span className={`rounded px-1.5 py-0.5 font-medium ${LEVEL_BADGE_CLASSES[w.floodLevel]}`}>
                      {t.hazard.flood}: {t.level[w.floodLevel]}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Changes since last week -- item 2: computed history, shown as real facts */}
      <Card>
        <CardContent className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-foreground">{t.outlook.changesTitle}</h2>
          {facts.methodChangeCaveats.length > 0 && (
            <div className="flex flex-col gap-1 rounded-lg border border-yellow-300 bg-yellow-50 px-3 py-2 text-xs text-yellow-900 dark:border-yellow-800 dark:bg-yellow-950 dark:text-yellow-300">
              <p className="font-semibold">{t.outlook.methodCaveatsTitle}</p>
              <ul className="list-disc pl-4">
                {facts.methodChangeCaveats.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            </div>
          )}
          {facts.levelChanges.length === 0 && facts.anomalyShifts.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t.outlook.noChanges}</p>
          ) : (
            <ul className="flex flex-col gap-1 text-xs text-foreground">
              {facts.levelChanges.map((c, i) => (
                <li key={`l${i}`}>
                  {t.outlook.levelChangeTemplate
                    .replace("{region}", `${c.regionNameEn} (${t.hazard[c.hazard]})`)
                    .replace("{from}", c.fromLevel === "none" ? t.level.none : t.level[c.fromLevel])
                    .replace("{to}", t.level[c.toLevel])}
                </li>
              ))}
              {facts.anomalyShifts.map((s, i) => (
                <li key={`a${i}`}>
                  {t.outlook.anomalyShiftTemplate
                    .replace("{region}", s.regionNameEn)
                    .replace("{variable}", s.variable === "rainfall_anomaly" ? t.outlook.rainfallVariableLabel : t.outlook.ndviVariableLabel)
                    .replace("{from}", s.fromLabel)
                    .replace("{to}", s.toLabel)}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Anticipated health risks -- every row already cites a rule, per rule 1 */}
      <Card>
        <CardContent className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-foreground">{t.outlook.healthRisksTitle}</h2>
          {facts.healthRisks.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t.outlook.noHealthRisks}</p>
          ) : (
            <ul className="flex flex-col gap-2 text-xs">
              {facts.healthRisks.map((r, i) => (
                <li key={i} className="border-l-2 border-border pl-2">
                  <p className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-foreground">{r.regionNameEn}</span>
                    <span className={`rounded px-1.5 py-0.5 font-medium ${LEVEL_BADGE_CLASSES[r.riskLevel]}`}>{r.disease}</span>
                  </p>
                  <p className="text-muted-foreground">{r.rationale}</p>
                  <p className="text-muted-foreground">{t.outlook.citedRulesTemplate.replace("{codes}", r.citedRuleCodes.join(", "))}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Recommended actions -- closed list, same as advisories */}
      <Card>
        <CardContent className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-foreground">{t.outlook.actionsTitle}</h2>
          {facts.actions.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t.outlook.noActions}</p>
          ) : (
            <ul className="flex flex-col gap-1 text-xs text-foreground">
              {facts.actions.map((a, i) => (
                <li key={i}>
                  {a.actionText}
                  {a.responsibleActor && <span className="text-muted-foreground"> — {a.responsibleActor}</span>}
                  {a.timeframe && <span className="text-muted-foreground"> ({a.timeframe})</span>}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Data vintage / uncertainty -- item 1's explicit ask */}
      <Card>
        <CardContent className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-foreground">{t.outlook.dataVintageTitle}</h2>
          <ul className="flex flex-col gap-1 text-xs text-foreground">
            {facts.dataVintage.map((v, i) => (
              <li key={i}>
                <span className="font-medium">{v.source}:</span> {v.description}
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-muted-foreground italic">{t.outlook.uncertaintyNote}</p>
          {/* The bulletin narrative is AI-generated and stored in Somali and
              English only -- there is no Kiswahili column and no live
              translation, by instruction. See RegionPanel for the same note. */}
          {showsEnglishContentNote(lang) && (
            <p className="text-[11px] text-muted-foreground italic">{t.aiContentEnglishNote}</p>
          )}
        </CardContent>
      </Card>

      {/* AI-written narrative, same 3-format x 2-language shape as advisories */}
      <div>
        <h2 className="mb-2 text-sm font-semibold text-foreground">{t.outlook.formatTabsTitle}</h2>
        <Tabs value={format} onValueChange={(v) => setFormat(v as OutlookFormat)}>
          <TabsList>
            <TabsTrigger value="whatsapp">{t.advisories.formatWhatsapp}</TabsTrigger>
            <TabsTrigger value="radio">{t.advisories.formatRadio}</TabsTrigger>
            <TabsTrigger value="memo">{t.advisories.formatMemo}</TabsTrigger>
          </TabsList>
          {FORMATS.map((f) => (
            <TabsContent key={f} value={f} className="flex flex-col gap-3">
              {LANGS.map((l) => (
                <Card key={l}>
                  <CardContent className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium uppercase text-muted-foreground">{l === "so" ? "Soomaali" : "English"}</span>
                      <Button type="button" variant="ghost" size="sm" onClick={() => handleCopy(`${outlook.id}-${f}-${l}`, outlook.content[f][l])}>
                        {copiedId === `${outlook.id}-${f}-${l}` ? t.outlook.linkCopied : t.outlook.copyLink}
                      </Button>
                    </div>
                    <p className="whitespace-pre-wrap text-sm">{outlook.content[f][l]}</p>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>
          ))}
        </Tabs>
      </div>

      {message && (
        <p className={`text-sm ${message.kind === "error" ? "text-destructive" : "text-success"}`} role={message.kind === "error" ? "alert" : "status"}>
          {message.text}
        </p>
      )}

      {!outlook.published_at && canApprove && (
        <Card className="border-brand-accent/40 bg-accent/20 shadow-sm">
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex flex-1 flex-col gap-1.5">
              <label htmlFor="approverName" className="text-sm font-medium text-foreground">
                {t.outlook.approverNameLabel}
              </label>
              <Input id="approverName" value={approverName} onChange={(e) => setApproverName(e.target.value)} placeholder={t.outlook.approverNamePlaceholder} />
            </div>
            <Button size="lg" className="h-11" onClick={handleApprove} disabled={approving || !approverName.trim()}>
              {approving ? t.outlook.approving : t.outlook.approveButton}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function OutlookContent({ initialOutlooks, user }: { initialOutlooks: WeeklyOutlookRow[]; user: CurrentUser }) {
  const { lang, t } = useLanguage();
  const [outlooks, setOutlooks] = useState(initialOutlooks);
  const [selectedId, setSelectedId] = useState<string | null>(initialOutlooks[0]?.id ?? null);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  const isAdmin = user.role === "admin";
  const selected = outlooks.find((o) => o.id === selectedId) ?? null;

  async function handleGenerate() {
    setGenerating(true);
    setMessage(null);
    const result = await generateOutlookForCurrentPeriod();
    setGenerating(false);

    if (result.status === "ok") {
      setOutlooks((prev) => [result.row, ...prev]);
      setSelectedId(result.row.id);
    } else if (result.status === "already_exists") {
      setMessage({ kind: "success", text: t.outlook.alreadyExists });
      setOutlooks((prev) => (prev.some((o) => o.id === result.row.id) ? prev : [result.row, ...prev]));
      setSelectedId(result.row.id);
    } else if (result.status === "no_data") {
      setMessage({ kind: "error", text: t.outlook.noData });
    } else if (result.status === "escalated") {
      setMessage({ kind: "error", text: t.outlook.escalated });
    } else {
      setMessage({ kind: "error", text: result.message });
    }
  }

  function handleApproved(updated: WeeklyOutlookRow) {
    setOutlooks((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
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
            {/* Scope chip: the bulletin is built from hazard_states, which
                only ever holds Ethiopian rows, so the page says so rather
                than letting a four-country platform imply four-country
                coverage. */}
            <div className="flex items-center gap-2">
              <h1 className="truncate font-heading text-lg font-semibold text-foreground">{t.outlook.title}</h1>
              <span className="shrink-0 rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{t.outlook.scopeBadge}</span>
            </div>
            <p className="truncate text-xs text-muted-foreground">{t.outlook.subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </header>

      {isAdmin && (
        <Button className="h-11 w-fit" onClick={handleGenerate} disabled={generating}>
          {generating ? t.outlook.generating : t.outlook.generate}
        </Button>
      )}
      {!isAdmin && <p className="text-xs text-muted-foreground">{t.outlook.generateAdminOnly}</p>}

      {message && (
        <p className={`text-sm ${message.kind === "error" ? "text-destructive" : "text-success"}`} role={message.kind === "error" ? "alert" : "status"}>
          {message.text}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <h2 className="text-sm font-semibold text-foreground">{t.outlook.listTitle}</h2>
        {outlooks.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.outlook.noOutlooksYet}</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {outlooks.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setSelectedId(o.id)}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  o.id === selectedId
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input text-foreground hover:bg-muted"
                }`}
              >
                {t.outlook.periodTemplate.replace("{start}", formatLongDate(o.period_start, lang)).replace("{end}", formatLongDate(o.period_end, lang))}
                {!o.published_at && " *"}
              </button>
            ))}
          </div>
        )}
      </div>

      {selected && <OutlookDetail outlook={selected} user={user} onApproved={handleApproved} />}
    </div>
  );
}

export function OutlookShell({ initialOutlooks, user }: { initialOutlooks: WeeklyOutlookRow[]; user: CurrentUser }) {
  return (
    <LanguageProvider>
      <OutlookContent initialOutlooks={initialOutlooks} user={user} />
    </LanguageProvider>
  );
}

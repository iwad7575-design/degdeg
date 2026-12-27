import Image from "next/image";
import Link from "next/link";
import { CalendarDays, CheckCircle2, FileQuestion, ShieldCheck, User } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  contentLanguage,
  DEFAULT_LANGUAGE,
  dictionaries,
  LANGUAGE_LABELS,
  LANGUAGES,
  showsEnglishContentNote,
  type Language,
} from "@/lib/i18n/dictionaries";

function resolveLang(param: string | undefined): Language {
  return (LANGUAGES as readonly string[]).includes(param ?? "") ? (param as Language) : DEFAULT_LANGUAGE;
}
import { formatLongDate } from "@/lib/i18n/formatDate";
import { LEVEL_BADGE_CLASSES, HAZARD_LEVELS } from "@/lib/hazard-levels";
import { HtmlLang } from "@/components/i18n/HtmlLang";
import { NotConfigured } from "@/components/NotConfigured";
import { PrintButton } from "@/components/advisories/PrintButton";
import { heldNote } from "@/lib/ai/heldNote";
import type { OutlookOutput, GenerateOutlookInput } from "@/lib/ai/outlook";

type WeeklyOutlookRow = {
  id: string;
  period_start: string;
  period_end: string;
  content: OutlookOutput;
  facts: GenerateOutlookInput;
  generated_by: string;
  approved_by_name: string | null;
  published_at: string;
};

export default async function PublicOutlookPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const { id } = await params;
  const { lang: langParam } = await searchParams;
  // Defaults to English, not Somali: this is a public, linkable surface that
  // reviewers across four countries reach by bare
  // URL, and it matches DEFAULT_LANGUAGE for the rest of the site. Somali is
  // one click away, and every share link generated from a Somali view already
  // carries ?lang=so, so a Somali reader who was sent the link still lands in
  // Somali. (app/a/[id], the per-advisory delivery page, deliberately still
  // defaults to Somali -- that one is sent TO health workers, not to
  // reviewers.)
  const lang: Language = resolveLang(langParam);
  const supabase = await createClient();

  // Anon RLS only returns this row if published_at is not null (see the
  // weekly_outlooks migration) -- a draft or a genuinely missing id both
  // come back empty, indistinguishably, same as the advisory share page.
  const { data: outlook } = await supabase
    .from("weekly_outlooks")
    .select("id, period_start, period_end, content, facts, generated_by, approved_by_name, published_at")
    .eq("id", id)
    .maybeSingle<WeeklyOutlookRow>();

  const t = dictionaries[lang];

  if (!outlook) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-2 p-6 text-center">
        <FileQuestion className="mb-1 h-8 w-8 text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">{dictionaries.so.publicOutlook.notFound}</p>
        <p className="text-sm text-muted-foreground">{dictionaries.en.publicOutlook.notFound}</p>
      </div>
    );
  }

  const facts = outlook.facts;
  // Outlooks from before 27 December 2026 have no count.
  const held = heldNote(facts.heldWarnings ?? 0);
  const publishedDate = formatLongDate(outlook.published_at, lang);

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-4 p-4 sm:p-6 print:p-0">
      <HtmlLang lang={lang} />
      <header className="flex items-center justify-between gap-3 print:hidden">
        <Link href="/" className="flex items-center gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <span className="font-heading text-base font-semibold text-foreground">{t.appName}</span>
          <span className="flex items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-foreground">
            <Image src="/logos/ahri-logo.jpg" alt="" width={12} height={12} className="shrink-0 rounded-sm" />
            AHRI
          </span>
        </Link>
        <div className="flex items-center gap-3">
          {/* One link per other language, each in its own language -- see
              app/outlooks/page.tsx for why a two-way toggle no longer works. */}
          <nav aria-label={t.languageToggle.controlLabel} className="flex items-center gap-2">
            {LANGUAGES.filter((option) => option !== lang).map((option) => (
              <Link
                key={option}
                href={`/o/${outlook.id}?lang=${option}`}
                className="rounded-sm text-xs font-medium text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {LANGUAGE_LABELS[option]}
              </Link>
            ))}
          </nav>
          <PrintButton label={t.publicOutlook.printLabel} />
        </div>
      </header>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm print:rounded-none print:border-2 print:shadow-none">
        <div className="flex items-center justify-between gap-3 border-b border-border bg-primary px-5 py-3 text-primary-foreground print:bg-transparent print:text-foreground">
          <span className="font-heading text-sm font-semibold">{t.appName} · AHRI</span>
          <span className="flex items-center gap-1 rounded-full bg-primary-foreground/15 px-2 py-0.5 text-[11px] font-medium print:border print:border-foreground print:bg-transparent">
            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden />
            {t.publicOutlook.officialLabel}
          </span>
        </div>

        <div className="flex flex-col gap-1 px-5 pt-5">
          <p className="text-xs font-medium tracking-wide text-brand-accent uppercase">
            {t.publicOutlook.periodTemplate.replace("{start}", formatLongDate(facts.periodStart, lang)).replace("{end}", formatLongDate(facts.periodEnd, lang))}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-xl font-semibold text-foreground">{t.outlook.title}</h1>
            <span className="shrink-0 rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{t.outlook.scopeBadge}</span>
          </div>
        </div>

        <div className="flex flex-col gap-4 px-5 py-5">
          {/* Same stored-content caveat as the listing page. */}
          {showsEnglishContentNote(lang) && (
            <p className="mb-2 text-xs text-muted-foreground italic print:hidden">{t.aiContentEnglishNote}</p>
          )}
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{outlook.content.memo[contentLanguage(lang)]}</p>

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

          <section className="flex flex-col gap-1.5 border-t border-border pt-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.outlook.highestRiskTitle}</h2>
            {held && <p className="text-xs font-medium text-foreground">{held[contentLanguage(lang)]}</p>}
            {facts.highestRiskWoredas.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t.outlook.noHighestRisk}</p>
            ) : (
              <ul className="flex flex-col gap-1 text-xs">
                {facts.highestRiskWoredas.map((w, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-foreground">{w.regionNameEn}</span>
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
          </section>

          <section className="flex flex-col gap-1.5 border-t border-border pt-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.outlook.healthRisksTitle}</h2>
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
                    <p className="text-muted-foreground">{t.outlook.citedRulesTemplate.replace("{codes}", r.citedRuleCodes.join(", "))}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="flex flex-col gap-1.5 border-t border-border pt-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.outlook.actionsTitle}</h2>
            {facts.actions.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t.outlook.noActions}</p>
            ) : (
              <ul className="flex flex-col gap-1 text-xs text-foreground">
                {facts.actions.map((a, i) => (
                  <li key={i}>
                    {a.actionText}
                    {a.responsibleActor && <span className="text-muted-foreground"> — {a.responsibleActor}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="flex flex-col gap-1.5 border-t border-border pt-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.outlook.dataVintageTitle}</h2>
            <ul className="flex flex-col gap-1 text-xs text-foreground">
              {facts.dataVintage.map((v, i) => (
                <li key={i}>
                  <span className="font-medium">{v.source}:</span> {v.description}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="flex flex-col gap-1.5 border-t border-border bg-muted/40 px-5 py-4 text-xs text-muted-foreground print:bg-transparent">
          <p className="flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {t.publicOutlook.publishedOn}: {publishedDate}
          </p>
          {outlook.approved_by_name && (
            <p className="flex items-center gap-1.5 font-medium text-success">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {t.publicOutlook.approvedByLabel}: {outlook.approved_by_name}
            </p>
          )}
          <p className="flex items-center gap-1.5">
            <User className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {t.publicOutlook.generatedBy}: {outlook.generated_by}
          </p>
        </div>
      </div>
    </div>
  );
}

// HAZARD_LEVELS imported for parity with the staff view's level-badge
// pattern even though this page renders a shorter appendix -- keeps the
// two views' visual language consistent if this list is extended later.
void HAZARD_LEVELS;

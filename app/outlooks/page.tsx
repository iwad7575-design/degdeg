import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, CalendarDays, FileQuestion, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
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
import { HtmlLang } from "@/components/i18n/HtmlLang";
import { NotConfigured } from "@/components/NotConfigured";
import type { OutlookOutput } from "@/lib/ai/outlook";

export const dynamic = "force-dynamic";

type WeeklyOutlookListRow = {
  id: string;
  period_start: string;
  period_end: string;
  content: OutlookOutput;
  approved_by: string | null;
  published_at: string;
};

const SUMMARY_MAX_LENGTH = 160;

function summarize(text: string): string {
  const collapsed = text.trim().replace(/\s+/g, " ");
  if (collapsed.length <= SUMMARY_MAX_LENGTH) return collapsed;
  return `${collapsed.slice(0, SUMMARY_MAX_LENGTH).trimEnd()}…`;
}

// Bilingual via a ?lang= query param, same pattern as /o/[id] -- each
// outlook row already stores both so/en content, so there's no per-row
// language to pick, just which one to render.
// Defaults to English, not Somali: this is a public, linkable surface that
// reviewers and partner institutions across four countries reach by bare
// URL, and it matches DEFAULT_LANGUAGE for the rest of the site. Somali is
// one click away, and every share link generated from a Somali view already
// carries ?lang=so, so a Somali reader who was sent the link still lands in
// Somali. (app/a/[id], the per-advisory delivery page, deliberately still
// defaults to Somali -- that one is sent TO health workers, not to
// reviewers.)
export default async function PublicOutlooksPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const { lang: langParam } = await searchParams;
  const lang: Language = resolveLang(langParam);
  const t = dictionaries[lang];

  const supabase = await createClient();

  // Anon RLS only returns rows with published_at is not null (see
  // weekly_outlooks_read_anon_published in the outlook migration) -- the
  // same gate /o/[id] and /a/[id] already rely on, not a new policy.
  const { data: outlooks } = await supabase
    .from("weekly_outlooks")
    .select("id, period_start, period_end, content, approved_by, published_at")
    .not("published_at", "is", null)
    .order("period_end", { ascending: false })
    .returns<WeeklyOutlookListRow[]>();

  const rows = outlooks ?? [];

  // The approving officer's ROLE is shown here (not their name, unlike the
  // full /o/[id] page) -- a deliberate choice for a scannable public list
  // that names several different people at once; the single-bulletin share
  // page keeps showing the name, unchanged. `users` RLS restricts reads to
  // self-or-admin, so an anon visitor's own session client can't resolve
  // this -- the admin client does a narrow id+role-only lookup instead.
  const approverIds = Array.from(new Set(rows.map((r) => r.approved_by).filter((id): id is string => id !== null)));
  const roleByUserId = new Map<string, string>();
  if (approverIds.length > 0) {
    const admin = createAdminClient();
    const { data: approvers } = await admin.from("users").select("id, role").in("id", approverIds);
    for (const approver of approvers ?? []) {
      roleByUserId.set(approver.id, approver.role);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-4 p-4 sm:p-6">
      <HtmlLang lang={lang} />
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href="/"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label={t.publicOutlooks.backLink}
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <Link href="/" className="flex items-center gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <span className="font-heading text-base font-semibold text-foreground">{t.appName}</span>
            <span className="flex items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-foreground">
              <Image src="/logos/ahri-logo.jpg" alt="" width={12} height={12} className="shrink-0 rounded-sm" />
              AHRI
            </span>
          </Link>
        </div>
        {/* Server-rendered page, so the language lives in the URL rather
            than in the client LanguageProvider's localStorage. Every
            language gets its own link, each labelled in its own language --
            a two-way "switch to the other one" toggle stops working the
            moment there are three. */}
        <nav aria-label={t.languageToggle.controlLabel} className="flex items-center gap-2">
          {LANGUAGES.filter((option) => option !== lang).map((option) => (
            <Link
              key={option}
              href={`/outlooks?lang=${option}`}
              className="rounded-sm text-xs font-medium text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {LANGUAGE_LABELS[option]}
            </Link>
          ))}
        </nav>
      </header>

      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-heading text-xl font-semibold text-foreground">{t.publicOutlooks.title}</h1>
          {/* Same Ethiopia-only scope chip as OutlookShell -- see there. */}
          <span className="shrink-0 rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{t.publicOutlooks.scopeBadge}</span>
        </div>
        <p className="text-sm text-muted-foreground">{t.publicOutlooks.subtitle}</p>
        {/* Bulletin summaries below are AI-generated and stored in Somali and
            English only -- there is no Kiswahili column and no live
            translation, by instruction. */}
        {showsEnglishContentNote(lang) && (
          <p className="text-xs text-muted-foreground italic">{t.aiContentEnglishNote}</p>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-10 text-center">
          <FileQuestion className="mb-1 h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="text-sm font-medium text-foreground">{t.publicOutlooks.emptyTitle}</p>
          <p className="text-sm text-muted-foreground">{t.publicOutlooks.emptyBody}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((row) => {
            const role = row.approved_by ? roleByUserId.get(row.approved_by) : null;
            const roleLabel = role ? t.auth.roles[role as keyof typeof t.auth.roles] : null;

            return (
              <Link
                key={row.id}
                href={`/o/${row.id}?lang=${lang}`}
                className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 shadow-sm transition-colors hover:border-brand-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-brand-accent">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {t.publicOutlooks.periodTemplate
                      .replace("{start}", formatLongDate(row.period_start, lang))
                      .replace("{end}", formatLongDate(row.period_end, lang))}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {t.publicOutlooks.publishedOnLabel}: {formatLongDate(row.published_at, lang)}
                  </span>
                </div>

                <p className="text-sm leading-relaxed text-foreground">{summarize(row.content.whatsapp[contentLanguage(lang)])}</p>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
                  <span>{roleLabel ? t.publicOutlooks.approvedByRoleTemplate.replace("{role}", roleLabel) : null}</span>
                  <span className="font-medium text-primary">{t.publicOutlooks.readMoreCta}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

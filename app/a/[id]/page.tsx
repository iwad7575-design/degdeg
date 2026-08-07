import Image from "next/image";
import Link from "next/link";
import { CalendarDays, CheckCircle2, FileQuestion, ShieldCheck, User } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { dictionaries, type Language } from "@/lib/i18n/dictionaries";
import { NotConfigured } from "@/components/NotConfigured";
import { PrintButton } from "@/components/advisories/PrintButton";
import type { AdvisoryFormat } from "@/lib/ai/advisory";

type AdvisoryRow = {
  id: string;
  region_id: string;
  lang: Language;
  audience: AdvisoryFormat;
  content: string;
  generated_by: string;
  approved_by_name: string | null;
  published_at: string;
};

export default async function PublicAdvisoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const { id } = await params;
  const supabase = await createClient();

  // Anon RLS only returns this row if published_at is not null (see
  // supabase/migrations/20260726120000_advisories.sql) — a draft or a
  // genuinely missing id both come back empty, indistinguishably (drafts
  // shouldn't be discoverable by guessing a url).
  const { data: advisory } = await supabase
    .from("advisories")
    .select("id, region_id, lang, audience, content, generated_by, approved_by_name, published_at")
    .eq("id", id)
    .maybeSingle<AdvisoryRow>();

  if (!advisory) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-2 p-6 text-center">
        <FileQuestion className="mb-1 h-8 w-8 text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">{dictionaries.so.publicAdvisory.notFound}</p>
        <p className="text-sm text-muted-foreground">{dictionaries.en.publicAdvisory.notFound}</p>
      </div>
    );
  }

  const t = dictionaries[advisory.lang];

  const [{ data: region }, { data: sibling }] = await Promise.all([
    supabase.from("regions").select("name_so, name_en").eq("id", advisory.region_id).maybeSingle(),
    supabase
      .from("advisories")
      .select("id")
      .eq("region_id", advisory.region_id)
      .eq("audience", advisory.audience)
      .neq("lang", advisory.lang)
      .not("published_at", "is", null)
      .maybeSingle(),
  ]);

  const regionName = region ? (advisory.lang === "so" ? region.name_so : region.name_en) : null;
  const formatLabel = t.advisories[
    advisory.audience === "whatsapp"
      ? "formatWhatsapp"
      : advisory.audience === "radio"
        ? "formatRadio"
        : "formatMemo"
  ];
  const publishedDate = new Date(advisory.published_at).toLocaleDateString(
    advisory.lang === "so" ? "so" : "en",
    { year: "numeric", month: "long", day: "numeric" },
  );

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-4 p-4 sm:p-6 print:p-0">
      <header className="flex items-center justify-between gap-3 print:hidden">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span className="font-heading text-base font-semibold text-foreground">{t.appName}</span>
          <span className="flex items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-foreground">
            <Image
              src="/logos/ahri-logo.jpg"
              alt=""
              width={12}
              height={12}
              className="shrink-0 rounded-sm"
            />
            AHRI
          </span>
        </Link>
        <div className="flex items-center gap-3">
          {sibling && (
            <Link
              href={`/a/${sibling.id}`}
              className="rounded-sm text-xs font-medium text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t.publicAdvisory.switchLanguage}
            </Link>
          )}
          <PrintButton label={t.publicAdvisory.printLabel} />
        </div>
      </header>

      {/* Printable card: an official masthead, the advisory text, and a
          metadata footer -- the whole point is that this can be forwarded
          or printed and still reads as a legitimate, attributable document. */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm print:rounded-none print:border-2 print:shadow-none">
        <div className="flex items-center justify-between gap-3 border-b border-border bg-primary px-5 py-3 text-primary-foreground print:bg-transparent print:text-foreground">
          <span className="font-heading text-sm font-semibold">{t.appName} · AHRI</span>
          <span className="flex items-center gap-1 rounded-full bg-primary-foreground/15 px-2 py-0.5 text-[11px] font-medium print:border print:border-foreground print:bg-transparent">
            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden />
            {t.publicAdvisory.officialLabel}
          </span>
        </div>

        <div className="flex flex-col gap-1 px-5 pt-5">
          <p className="text-xs font-medium tracking-wide text-brand-accent uppercase">{formatLabel}</p>
          {regionName && (
            <h1 className="font-heading text-xl font-semibold text-foreground">{regionName}</h1>
          )}
        </div>

        <div className="px-5 py-5">
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {advisory.content}
          </p>
        </div>

        <div className="flex flex-col gap-1.5 border-t border-border bg-muted/40 px-5 py-4 text-xs text-muted-foreground print:bg-transparent">
          <p className="flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {t.publicAdvisory.publishedOn}: {publishedDate}
          </p>
          {advisory.approved_by_name && (
            <p className="flex items-center gap-1.5 font-medium text-success">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {t.publicAdvisory.approvedByLabel}: {advisory.approved_by_name}
            </p>
          )}
          <p className="flex items-center gap-1.5">
            <User className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {t.publicAdvisory.generatedBy}: {advisory.generated_by}
          </p>
        </div>
      </div>
    </div>
  );
}

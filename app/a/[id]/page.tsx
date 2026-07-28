import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { dictionaries, type Language } from "@/lib/i18n/dictionaries";
import { NotConfigured } from "@/components/NotConfigured";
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

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-3">
        <Link href="/" className="text-sm font-semibold">
          {t.appName}
        </Link>
        {sibling && (
          <Link href={`/a/${sibling.id}`} className="text-xs font-medium text-primary underline">
            {t.publicAdvisory.switchLanguage}
          </Link>
        )}
      </header>

      <div>
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{formatLabel}</p>
        {regionName && <h1 className="text-lg font-semibold">{regionName}</h1>}
      </div>

      <div className="rounded-md border bg-muted/30 p-4">
        <p className="whitespace-pre-wrap text-sm">{advisory.content}</p>
      </div>

      <footer className="flex flex-col gap-1 text-xs text-muted-foreground">
        <p>
          {t.publicAdvisory.publishedOn}:{" "}
          {new Date(advisory.published_at).toLocaleDateString(advisory.lang === "so" ? "so" : "en", {
            year: "numeric",
            month: "long",
            day: "numeric",
          })}
        </p>
        {advisory.approved_by_name && <p>{advisory.approved_by_name}</p>}
        <p>
          {t.publicAdvisory.generatedBy}: {advisory.generated_by}
        </p>
      </footer>
    </div>
  );
}

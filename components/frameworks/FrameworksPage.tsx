"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight, CircleAlert, Construction } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { showsEnglishContentNote } from "@/lib/i18n/dictionaries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { frameworksContent } from "@/lib/i18n/frameworks-content";

function FrameworksContentView() {
  const { lang, t } = useLanguage();
  const c = frameworksContent[lang];

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-3">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href="/"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="truncate font-heading text-lg font-semibold text-foreground">{t.appName}</h1>
        </div>
        <LanguageToggle />
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <h1 className="text-2xl font-semibold text-foreground">{c.title}</h1>
        <div className="mt-4 flex flex-col gap-3">
          {c.intro.map((paragraph, i) => (
            <p key={i} className="text-sm leading-relaxed text-muted-foreground">
              {paragraph}
            </p>
          ))}
        </div>
        {/* These sections state precisely what Degdeg does and does NOT
            claim about certification and endorsement. They stay in English
            for a Kiswahili reader rather than being machine-drafted -- an
            unreviewed draft could misstate an institutional relationship --
            so the page says so instead of leaving it unexplained. */}
        {showsEnglishContentNote(lang) && (
          <p className="mt-4 rounded-md border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {t.aiContentEnglishNote}
          </p>
        )}

        <div className="mt-8 flex flex-col gap-5">
          {c.frameworks.map((framework) => (
            <Card key={framework.id} id={framework.id} className="scroll-mt-6 gap-3 shadow-sm">
              <CardHeader className="gap-1">
                <CardTitle className="font-heading text-lg leading-snug">{framework.name}</CardTitle>
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  {framework.issuingBody}
                </p>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm">
                <p className="leading-relaxed text-muted-foreground">{framework.summary}</p>

                <div className="flex flex-col gap-1.5">
                  <p className="text-xs font-semibold tracking-wide text-foreground/80 uppercase">
                    {c.alignmentLabel}
                  </p>
                  <ul className="flex flex-col gap-1.5">
                    {framework.alignment.map((point, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-accent" aria-hidden />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>

                {framework.outOfScope && framework.outOfScope.length > 0 && (
                  <div className="flex flex-col gap-1.5 rounded-lg bg-muted/60 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      {c.outOfScopeLabel}
                    </p>
                    <ul className="flex flex-col gap-1.5">
                      {framework.outOfScope.map((point, i) => (
                        <li key={i} className="text-xs leading-relaxed text-muted-foreground">
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <a
                  href={framework.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-fit items-center gap-1 text-xs font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {c.sourceLinkLabel}: {framework.sourceLabel}
                  <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden />
                </a>
              </CardContent>
            </Card>
          ))}
        </div>

        <section className="mt-8 flex flex-col gap-2 rounded-lg border border-border bg-muted/60 p-4">
          <p className="flex items-center gap-1.5 font-heading text-base font-semibold text-foreground">
            <Construction className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            {c.notClaimedTitle}
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">{c.notClaimedIntro}</p>
          <ul className="mt-1 flex flex-col gap-2">
            {c.notClaimedItems.map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-8 flex justify-center">
          <Button variant="outline" className="h-11" render={<Link href="/about/methodology" />}>
            {c.methodologyCtaLabel}
          </Button>
        </div>
      </main>
    </div>
  );
}

export function FrameworksPage() {
  return (
    <LanguageProvider>
      <FrameworksContentView />
    </LanguageProvider>
  );
}

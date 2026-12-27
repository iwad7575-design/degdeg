"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { showsEnglishContentNote } from "@/lib/i18n/dictionaries";
import { methodologyContent } from "@/lib/i18n/methodology-content";

function MethodologyContentView() {
  const { lang, t } = useLanguage();
  const c = methodologyContent[lang];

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

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
        <h1 className="text-2xl font-semibold text-foreground">{c.title}</h1>
        <div className="mt-4 flex flex-col gap-3">
          {c.intro.map((paragraph, i) => (
            <p key={i} className="text-sm leading-relaxed text-muted-foreground">
              {paragraph}
            </p>
          ))}
        </div>
        {/* The methodology annex is a long technical document written for
            due-diligence readers. It was out of the Kiswahili scope, so a
            Kiswahili reader gets it in English and is told so rather than
            being left to wonder why. */}
        {showsEnglishContentNote(lang) && (
          <p className="mt-4 rounded-md border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {t.aiContentEnglishNote}
          </p>
        )}

        <section className="mt-6 flex flex-col gap-3 rounded-lg border border-border bg-muted/40 p-4">
          <div>
            <h2 className="font-heading text-base font-semibold text-foreground">{c.frameworkMapTitle}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{c.frameworkMapIntro}</p>
          </div>
          <ul className="flex flex-col gap-2 border-t border-border pt-3">
            {c.frameworkMapRows.map((row) => (
              <li
                key={row.capability}
                className="flex flex-col gap-0.5 text-sm sm:flex-row sm:items-baseline sm:gap-2"
              >
                <span className="font-medium text-foreground">{row.capability}</span>
                <span className="hidden text-muted-foreground sm:inline" aria-hidden>
                  →
                </span>
                <Link
                  href={row.href}
                  className="w-fit text-muted-foreground underline-offset-2 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {row.frameworkElement}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-10 flex flex-col gap-8">
          {c.sections.map((section) => {
            const isDataSources = section.id === "data-sources";
            const introParagraphs = isDataSources ? section.body.slice(0, 1) : section.body;
            const restParagraphs = isDataSources ? section.body.slice(1) : [];
            return (
              <section key={section.heading} id={section.id} className="scroll-mt-6">
                <h2 className="font-heading text-lg font-semibold text-foreground">{section.heading}</h2>
                {isDataSources &&
                  c.corrections.map((correction) => (
                    <div
                      key={correction.id}
                      id={correction.id}
                      className="mt-3 scroll-mt-6 rounded-lg border border-amber-600/40 bg-amber-100 p-4 text-amber-950 dark:bg-amber-950 dark:text-amber-200"
                    >
                      <h3 className="text-sm font-semibold">{correction.heading}</h3>
                      <div className="mt-2 flex flex-col gap-2">
                        {correction.body.map((paragraph) => (
                          <p key={paragraph} className="text-sm leading-relaxed">
                            {paragraph}
                          </p>
                        ))}
                      </div>
                    </div>
                  ))}
                <div className="mt-2 flex flex-col gap-3">
                  {introParagraphs.map((paragraph, i) => (
                    <p key={i} className="text-sm leading-relaxed text-muted-foreground">
                      {paragraph}
                    </p>
                  ))}
                </div>
                {isDataSources && (
                  <div className="mt-4 overflow-x-auto rounded-lg border border-border">
                    <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-border bg-muted/60">
                          {[
                            c.dataSourcesTableHeaders.source,
                            c.dataSourcesTableHeaders.resolution,
                            c.dataSourcesTableHeaders.cadence,
                            c.dataSourcesTableHeaders.latency,
                            c.dataSourcesTableHeaders.licence,
                            c.dataSourcesTableHeaders.method,
                          ].map((header) => (
                            <th key={header} className="px-3 py-2 font-semibold text-foreground">
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {c.dataSourcesTable.map((row) => (
                          <tr key={row.name} className="border-b border-border last:border-b-0">
                            <td className="px-3 py-2 font-medium text-foreground">{row.name}</td>
                            <td className="px-3 py-2 text-muted-foreground">{row.resolution}</td>
                            <td className="px-3 py-2 text-muted-foreground">{row.cadence}</td>
                            <td className="px-3 py-2 text-muted-foreground">{row.latency}</td>
                            <td className="px-3 py-2 text-muted-foreground">{row.licence}</td>
                            <td className="px-3 py-2 text-muted-foreground">{row.method}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {restParagraphs.length > 0 && (
                  <div className="mt-3 flex flex-col gap-3">
                    {restParagraphs.map((paragraph, i) => (
                      <p key={i} className="text-sm leading-relaxed text-muted-foreground">
                        {paragraph}
                      </p>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <div className="mt-8 flex justify-center">
          <Link
            href="/frameworks"
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {c.frameworksCtaLabel}
            <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
          </Link>
        </div>
      </main>
    </div>
  );
}

export function MethodologyPage() {
  return (
    <LanguageProvider>
      <MethodologyContentView />
    </LanguageProvider>
  );
}

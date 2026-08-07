"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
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
          {c.sections.map((section) => (
            <section key={section.heading} id={section.id} className="scroll-mt-6">
              <h2 className="font-heading text-lg font-semibold text-foreground">{section.heading}</h2>
              <div className="mt-2 flex flex-col gap-3">
                {section.body.map((paragraph, i) => (
                  <p key={i} className="text-sm leading-relaxed text-muted-foreground">
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ))}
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

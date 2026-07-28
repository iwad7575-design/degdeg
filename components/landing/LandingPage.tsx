"use client";

import Link from "next/link";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { landingContent } from "@/lib/i18n/landing-content";
import type { CurrentUser } from "@/lib/auth/types";

function LandingContent({ user }: { user: CurrentUser | null }) {
  const { lang, t } = useLanguage();
  const c = landingContent[lang];

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-3 border-b bg-background px-4 py-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold">{t.appName}</h1>
          <p className="truncate text-xs text-muted-foreground">{c.badge}</p>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto flex max-w-3xl flex-col items-center gap-4 px-4 py-14 text-center">
          <h2 className="text-2xl font-semibold sm:text-3xl">{c.heroTagline}</h2>
          <p className="max-w-xl text-muted-foreground">{c.heroOneLiner}</p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <Button size="lg" render={<Link href="/dashboard" />}>
              {c.ctaDemo}
            </Button>
            <Button size="lg" variant="outline" render={<Link href="/about/methodology" />}>
              {c.ctaMethodology}
            </Button>
          </div>
        </section>

        {/* Problem */}
        <section className="border-t bg-muted/30 px-4 py-12">
          <div className="mx-auto max-w-4xl">
            <h3 className="text-xl font-semibold">{c.problemTitle}</h3>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{c.problemIntro}</p>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {c.problemGaps.map((gap) => (
                <Card key={gap.title}>
                  <CardHeader>
                    <CardTitle className="text-base">{gap.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-muted-foreground">{gap.body}</CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="border-t px-4 py-12">
          <div className="mx-auto max-w-4xl">
            <h3 className="text-xl font-semibold">{c.howItWorksTitle}</h3>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{c.howItWorksIntro}</p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {c.howItWorksSteps.map((step) => (
                <Card key={step.title}>
                  <CardHeader>
                    <CardTitle className="text-base">{step.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-muted-foreground">{step.body}</CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Credibility */}
        <section className="border-t bg-muted/30 px-4 py-12">
          <div className="mx-auto max-w-4xl">
            <h3 className="text-xl font-semibold">{c.credibilityTitle}</h3>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{c.credibilityIntro}</p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {c.credibilityPoints.map((point) => (
                <Card key={point.title}>
                  <CardHeader>
                    <CardTitle className="text-base">{point.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-muted-foreground">{point.body}</CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Audience */}
        <section className="border-t px-4 py-12">
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 text-center">
            <h3 className="text-xl font-semibold">{c.audienceTitle}</h3>
            <p className="max-w-2xl text-sm text-muted-foreground">{c.audienceBody}</p>
            <Button variant="outline" render={<Link href="/about/methodology" />}>
              {c.ctaMethodology}
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t px-4 py-6 text-center text-xs text-muted-foreground">
        {c.footerTagline}
      </footer>
    </div>
  );
}

export function LandingPage({ user }: { user: CurrentUser | null }) {
  return (
    <LanguageProvider>
      <LandingContent user={user} />
    </LanguageProvider>
  );
}

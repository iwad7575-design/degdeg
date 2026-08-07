"use client";

import { Fragment } from "react";
import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpenCheck,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Database,
  FileCheck2,
  Landmark,
  Link2,
  Map as MapIcon,
  MessageSquareText,
  Radar,
  Radio,
  ScrollText,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { landingContent } from "@/lib/i18n/landing-content";
import { frameworksContent } from "@/lib/i18n/frameworks-content";
import type { CurrentUser } from "@/lib/auth/types";
import type { WoredaProperties } from "@/components/dashboard/HazardMap";

const HazardMap = dynamic(() => import("@/components/dashboard/HazardMap").then((m) => m.HazardMap), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

type PreviewFeatureCollection = GeoJSON.FeatureCollection<
  GeoJSON.Polygon | GeoJSON.MultiPolygon,
  WoredaProperties
>;

const PROBLEM_ICONS: LucideIcon[] = [Radio, ArrowLeftRight, ClipboardCheck];
const HOW_IT_WORKS_ICONS: LucideIcon[] = [Radar, TrendingUp, MessageSquareText, ShieldCheck];
const CREDIBILITY_ICONS: LucideIcon[] = [Link2, FileCheck2, UserCheck, ScrollText];

function resolveTemplate(template: string, n: number): string {
  return template.replace("{n}", String(n));
}

function LandingContent({
  user,
  previewMapData,
  woredaCount,
  updatedHoursAgo,
}: {
  user: CurrentUser | null;
  previewMapData: PreviewFeatureCollection | null;
  woredaCount: number | null;
  updatedHoursAgo: number | null;
}) {
  const { lang, t } = useLanguage();
  const c = landingContent[lang];

  const stats: { icon: LucideIcon; text: string }[] = [
    { icon: Users, text: resolveTemplate(c.stats.woredasTemplate, woredaCount ?? 100) },
    {
      icon: Clock,
      text:
        updatedHoursAgo != null && updatedHoursAgo <= 48
          ? resolveTemplate(c.stats.updatedAgoTemplate, updatedHoursAgo)
          : c.stats.updatedNightly,
    },
    { icon: BookOpenCheck, text: c.stats.sources },
    { icon: Database, text: c.stats.passages },
    { icon: ShieldCheck, text: c.stats.approved },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-3">
        <div className="min-w-0">
          <h1 className="truncate font-heading text-lg font-semibold text-foreground">{t.appName}</h1>
          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
            <Image
              src="/logos/icon-512.png"
              alt=""
              width={14}
              height={14}
              className="shrink-0 rounded-full"
            />
            {c.badge}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </header>

      <main className="flex-1">
        {/* Hero: copy left, live map preview right (mobile: copy first, map below) */}
        <section className="border-b border-border">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-2 lg:items-center lg:gap-12 lg:py-16">
            <div className="flex flex-col items-start gap-4 text-left">
              <p className="text-xs font-semibold tracking-wide text-brand-accent uppercase">{c.eyebrow}</p>
              <h2 className="text-balance font-heading text-3xl font-bold leading-tight text-foreground sm:text-4xl lg:text-5xl">
                {c.heroHeadline}
              </h2>
              <p className="max-w-xl text-pretty text-base text-muted-foreground sm:text-lg">
                {c.heroSubline}
              </p>
              <p className="max-w-xl text-pretty text-sm text-muted-foreground/90">
                {c.scopeLine}
              </p>
              <Link
                href="/frameworks"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-brand-accent/50 hover:text-brand-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Landmark className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {c.frameworkKicker}
              </Link>
              <div className="mt-2 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                <Button size="lg" className="h-11" render={<Link href="/dashboard" />}>
                  {c.ctaDemo}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Button>
                <Button size="lg" variant="outline" className="h-11" render={<Link href="/about/methodology" />}>
                  {c.ctaMethodology}
                </Button>
              </div>
            </div>

            <div className="hero-map-preview group relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border bg-card shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-accent/50 hover:shadow-xl sm:aspect-video lg:aspect-[4/3]">
              {/* Map layer: pointer-events disabled so clicks fall through
                  to the full-area link below. The MapLibre attribution
                  control re-enables its own pointer-events (see globals.css)
                  so it stays independently clickable, per OSM's licensing
                  requirement, above the overlay link. */}
              <div className="pointer-events-none absolute inset-0">
                {previewMapData ? (
                  <HazardMap data={previewMapData} interactive={false} />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center bg-gradient-to-br from-secondary to-accent"
                    role="img"
                    aria-label={c.mapPreviewFallback}
                  >
                    <MapIcon className="h-10 w-10 text-brand-accent/50" aria-hidden />
                  </div>
                )}
              </div>

              {/* Full-area click target -- the map itself has no text, so
                  the accessible name lives entirely on this link. */}
              <Link
                href="/dashboard"
                aria-label={c.mapPreviewAriaLabel}
                className="absolute inset-0 z-10 cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />

              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-start bg-gradient-to-t from-primary/90 via-primary/50 to-transparent px-4 pb-4 pt-10">
                <span className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary-foreground px-4 text-sm font-semibold text-primary shadow-md transition-transform duration-200 group-hover:scale-[1.02]">
                  {c.mapPreviewCta}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Proof / stats strip */}
        <section className="border-b border-border bg-secondary/60 px-4 py-6">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {stats.map((stat, i) => (
              <div key={i} className="flex items-start gap-2.5">
                <stat.icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent" aria-hidden />
                <p className="text-sm leading-snug font-medium text-foreground">{stat.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Problem */}
        <section className="border-b border-border px-4 py-12">
          <div className="mx-auto max-w-5xl">
            <h3 className="text-xl font-semibold text-foreground">{c.problemTitle}</h3>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{c.problemIntro}</p>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {c.problemGaps.map((gap, i) => {
                const Icon = PROBLEM_ICONS[i];
                return (
                  <Card key={gap.title} className="shadow-sm">
                    <CardHeader>
                      <div className="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-accent text-accent-foreground">
                        <Icon className="h-4.5 w-4.5" aria-hidden />
                      </div>
                      <CardTitle className="text-base">{gap.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="text-sm leading-relaxed text-muted-foreground">
                      {gap.body}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* How it works: 4-stage horizontal flow */}
        <section className="border-b border-border bg-secondary/60 px-4 py-12">
          <div className="mx-auto max-w-6xl">
            <h3 className="text-xl font-semibold text-foreground">{c.howItWorksTitle}</h3>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{c.howItWorksIntro}</p>
            <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-stretch lg:gap-0">
              {c.howItWorksSteps.map((step, i) => {
                const Icon = HOW_IT_WORKS_ICONS[i];
                return (
                  <Fragment key={step.title}>
                    <Card className="flex-1 shadow-sm">
                      <CardHeader>
                        <div className="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Icon className="h-4.5 w-4.5" aria-hidden />
                        </div>
                        <CardTitle className="text-base">{step.title}</CardTitle>
                      </CardHeader>
                      <CardContent className="flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground">
                        {step.body}
                        <Link
                          href="/frameworks#ew4all"
                          className="inline-flex w-fit items-center rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:text-brand-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          {step.pillar}
                        </Link>
                      </CardContent>
                    </Card>
                    {i < c.howItWorksSteps.length - 1 && (
                      <div className="hidden shrink-0 items-center justify-center px-2 lg:flex" aria-hidden>
                        <ChevronRight className="h-5 w-5 text-brand-accent" />
                      </div>
                    )}
                  </Fragment>
                );
              })}
            </div>
          </div>
        </section>

        {/* Credibility */}
        <section className="border-b border-border px-4 py-12">
          <div className="mx-auto max-w-5xl">
            <h3 className="text-xl font-semibold text-foreground">{c.credibilityTitle}</h3>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{c.credibilityIntro}</p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {c.credibilityPoints.map((point, i) => {
                const Icon = CREDIBILITY_ICONS[i];
                return (
                  <Card key={point.title} className="shadow-sm">
                    <CardHeader>
                      <div className="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-accent text-accent-foreground">
                        <Icon className="h-4.5 w-4.5" aria-hidden />
                      </div>
                      <CardTitle className="text-base">{point.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="text-sm leading-relaxed text-muted-foreground">
                      {point.body}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Audience */}
        <section className="px-4 py-12">
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 text-center">
            <h3 className="text-xl font-semibold text-foreground">{c.audienceTitle}</h3>
            <p className="max-w-2xl text-sm text-muted-foreground">{c.audienceBody}</p>
            <Button variant="outline" className="h-11" render={<Link href="/about/methodology" />}>
              {c.ctaMethodology}
            </Button>
          </div>
        </section>

        {/* Backed by / recognition -- understated on purpose, placed after
            the main value-prop arc rather than competing with it. */}
        <section className="border-t border-border bg-secondary/40 px-4 py-10">
          <div className="mx-auto flex max-w-4xl flex-col items-center gap-4 text-center">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {c.backedByLabel}
            </p>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {c.backedByText}
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-4">
              {/* Uniform white card behind every logo, not just UNDP's: none
                  of the three source files are actually transparent --
                  UNDP has a solid blue square baked in, AAU and EAII have
                  off-white/white baked in that's subtly different from the
                  page's teal-tinted background. A matching card behind all
                  three avoids both the blue-square clash and a faint
                  background-mismatch halo on the other two, and keeps them
                  reading as one consistent row. */}
              {[
                { src: "/logos/partners/undp.png", alt: "UNDP Ethiopia" },
                { src: "/logos/partners/eaii.png", alt: "Ethiopian Artificial Intelligence Institute" },
                { src: "/logos/partners/aau.png", alt: "Addis Ababa University" },
              ].map((logo) => (
                <div
                  key={logo.src}
                  className="flex h-16 w-32 items-center justify-center rounded-lg border border-border bg-card p-2.5 shadow-sm"
                >
                  <div className="relative h-full w-full">
                    <Image src={logo.src} alt={logo.alt} fill className="object-contain" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Guided-by strip: text chips, not framework logos -- we're not
            endorsed by any of these bodies, so borrowing their visual
            identity would misrepresent the relationship the copy is
            careful to state honestly (aligned with, not partnered with). */}
        <section className="border-t border-border bg-secondary/40 px-4 py-8">
          <div className="mx-auto flex max-w-4xl flex-col items-center gap-3 text-center">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {c.guidedByLabel}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {frameworksContent[lang].frameworks.map((framework) => (
                <Link
                  key={framework.id}
                  href={`/frameworks#${framework.id}`}
                  className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-brand-accent/50 hover:text-brand-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {framework.shortName}
                </Link>
              ))}
            </div>
            <Link
              href="/frameworks"
              className="text-xs font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {c.guidedByCta}
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card px-4 py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-2">
            <a
              href="https://shifa-et.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-fit items-center gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Image
                src="/logos/icon-512.png"
                alt=""
                width={20}
                height={20}
                className="shrink-0 rounded-full"
              />
              <span className="font-heading text-sm font-semibold text-foreground underline underline-offset-2">
                SHIFA
              </span>
              <span className="text-xs text-muted-foreground">{c.footer.shifaTagline}</span>
            </a>
            <a
              href="https://scip-et.com"
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-fit items-center gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="h-5 w-5 shrink-0" aria-hidden />
              <span className="font-heading text-sm font-semibold text-foreground underline underline-offset-2">
                SCIP
              </span>
              <span className="text-xs text-muted-foreground">{c.footer.scipTagline}</span>
            </a>
            <Link
              href="/frameworks"
              className="w-fit rounded-sm text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {c.footer.frameworkStatement}
            </Link>
          </div>

          <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <Link
              href="/about/methodology"
              className="rounded-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {c.footer.methodology}
            </Link>
            <Link
              href="/frameworks"
              className="rounded-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {c.footer.frameworks}
            </Link>
            <a
              href="mailto:info@shifa-et.org"
              className="rounded-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {c.footer.contact}: info@shifa-et.org
            </a>
            <LanguageToggle />
          </nav>
        </div>
      </footer>
    </div>
  );
}

export function LandingPage({
  user,
  previewMapData = null,
  woredaCount = null,
  updatedHoursAgo = null,
}: {
  user: CurrentUser | null;
  previewMapData?: PreviewFeatureCollection | null;
  woredaCount?: number | null;
  updatedHoursAgo?: number | null;
}) {
  return (
    <LanguageProvider>
      <LandingContent
        user={user}
        previewMapData={previewMapData}
        woredaCount={woredaCount}
        updatedHoursAgo={updatedHoursAgo}
      />
    </LanguageProvider>
  );
}

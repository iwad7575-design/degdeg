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
  Globe2,
  Landmark,
  Layers,
  Link2,
  Map as MapIcon,
  MessageSquareText,
  Newspaper,
  Radar,
  Radio,
  MapPinned,
  Satellite,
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
import { HatchSwatch } from "@/components/dashboard/Legend";
import type { CurrentUser } from "@/lib/auth/types";
import type { CountryIso3, WoredaProperties } from "@/components/dashboard/HazardMap";

const HazardMap = dynamic(() => import("@/components/dashboard/HazardMap").then((m) => m.HazardMap), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

type PreviewFeatureCollection = GeoJSON.FeatureCollection<
  GeoJSON.Polygon | GeoJSON.MultiPolygon,
  WoredaProperties
>;

/**
 * One country's coverage, computed in app/page.tsx from `regions` at request
 * time. Nothing here is hardcoded: if a district is added, removed, or
 * flipped to operational in the database, this page follows it without a
 * code change.
 */
export type CountryCoverage = {
  iso3: CountryIso3;
  districtCount: number;
  /** Named when short enough to list; null means show districtCount instead. */
  districtNames: { en: string; so: string }[] | null;
  rulesStatus: "operational" | "pending_codesign";
};

const PROBLEM_ICONS: LucideIcon[] = [Radio, ArrowLeftRight, ClipboardCheck];
const HOW_IT_WORKS_ICONS: LucideIcon[] = [Radar, TrendingUp, MessageSquareText, ShieldCheck];
const CREDIBILITY_ICONS: LucideIcon[] = [Link2, FileCheck2, UserCheck, ScrollText];

function resolveTemplate(template: string, n: number): string {
  return template.replace("{n}", String(n));
}

function LandingContent({
  user,
  previewMapData,
  coverage,
  updatedHoursAgo,
  hasPublishedOutlook,
}: {
  user: CurrentUser | null;
  previewMapData: PreviewFeatureCollection | null;
  coverage: CountryCoverage[];
  updatedHoursAgo: number | null;
  hasPublishedOutlook: boolean;
}) {
  const { lang, t } = useLanguage();
  const c = landingContent[lang];

  // Both figures come from the coverage rows, so the strip can never claim a
  // country or a district the database doesn't hold. Omitted entirely rather
  // than defaulted when the query failed -- a wrong count is worse than none.
  const totalDistricts = coverage.reduce((sum, row) => sum + row.districtCount, 0);
  const stats: { icon: LucideIcon; text: string }[] = [
    ...(coverage.length > 0
      ? [
          { icon: Globe2, text: resolveTemplate(c.stats.countriesTemplate, coverage.length) },
          { icon: Users, text: resolveTemplate(c.stats.districtsTemplate, totalDistricts) },
        ]
      : []),
    { icon: Satellite, text: c.stats.eoSources },
    { icon: Layers, text: c.stats.mapLayers },
    {
      icon: Clock,
      text:
        updatedHoursAgo != null && updatedHoursAgo <= 48
          ? resolveTemplate(c.stats.updatedAgoTemplate, updatedHoursAgo)
          : c.stats.updatedNightly,
    },
    { icon: BookOpenCheck, text: c.stats.sources },
    { icon: Database, text: c.stats.passages },
    { icon: Newspaper, text: c.stats.weeklyBulletin },
    { icon: ShieldCheck, text: c.stats.approved },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-3">
        <div className="min-w-0">
          <h1 className="truncate font-heading text-lg font-semibold text-foreground">{t.appName}</h1>
          <a
            href="https://ai.ahri.gov.et/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-fit items-center gap-1.5 truncate rounded-sm text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Image
              src="/logos/ahri-logo.jpg"
              alt="AHRI AI Innovation Lab"
              width={16}
              height={16}
              className="shrink-0 rounded-sm border border-border"
            />
            <span className="truncate">{c.badge}</span>
          </a>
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
                  // "all" so the preview opens on the four-country
                  // footprint rather than framing Ethiopia alone -- this is
                  // the first thing a reviewer sees, and the positioning
                  // above it claims four countries.
                  <HazardMap data={previewMapData} interactive={false} country="all" />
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

        {/* Data sources -- names each Earth-observation/forecast input and its
            cadence, using the same observed/forecast vocabulary as the map
            legends (never "real-time"). */}
        <section className="border-b border-border px-4 py-12">
          <div className="mx-auto max-w-5xl">
            <h3 className="text-xl font-semibold text-foreground">{c.dataSourcesTitle}</h3>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{c.dataSourcesIntro}</p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {c.dataSources.map((source) => (
                <Card key={source.name} className="shadow-sm">
                  <CardContent className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground">{source.name}</p>
                      <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {source.kind}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">{source.contribution}</p>
                    <p className="text-xs text-muted-foreground/80">{source.cadence}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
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

        {/* Weekly Outlook -- a product mention, not a full section: the
            bulletin is generated by the same pipeline described above.
            Hidden entirely until at least one bulletin is published, so a
            visitor is never sent to an empty /outlooks page. */}
        {hasPublishedOutlook && (
          <section className="border-b border-border bg-secondary/60 px-4 py-10">
            <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 text-center">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Newspaper className="h-4.5 w-4.5" aria-hidden />
              </div>
              <h3 className="text-xl font-semibold text-foreground">{c.weeklyOutlookTitle}</h3>
              <p className="max-w-2xl text-sm text-muted-foreground">{c.weeklyOutlookBody}</p>
              <Button variant="outline" className="h-11" render={<Link href="/outlooks" />}>
                {c.weeklyOutlookCta}
              </Button>
            </div>
          </section>
        )}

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

        {/* Coverage -- every figure below is computed from `regions` in
            app/page.tsx, never written here. The status badge is the one
            place on this page that states, per country, whether hazard rules
            actually run; the pending badge reuses the map legend's own
            HatchSwatch so the page and the map cannot disagree about what
            "rules pending" looks like. */}
        {coverage.length > 0 && (
          <section className="border-b border-border bg-secondary/60 px-4 py-12">
            <div className="mx-auto max-w-5xl">
              <h3 className="text-xl font-semibold text-foreground">{c.coverage.title}</h3>
              <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{c.coverage.intro}</p>
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {coverage.map((row) => {
                  const isOperational = row.rulesStatus === "operational";
                  return (
                    <Card key={row.iso3} className="shadow-sm">
                      <CardHeader>
                        <div className="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-accent text-accent-foreground">
                          <MapPinned className="h-4.5 w-4.5" aria-hidden />
                        </div>
                        <CardTitle className="text-base">{t.countrySelector[row.iso3]}</CardTitle>
                      </CardHeader>
                      <CardContent className="flex flex-col gap-2.5">
                        <div className="flex flex-col gap-0.5">
                          <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                            {c.coverage.unitLabel}
                          </p>
                          <p className="text-sm text-foreground">
                            {t.map.unitNameByCountry[row.iso3] ?? t.map.unitNameFallback}
                          </p>
                        </div>
                        <p className="text-sm leading-relaxed text-muted-foreground">
                          {row.districtNames
                            ? row.districtNames.map((n) => (lang === "so" ? n.so : n.en)).join(", ")
                            : resolveTemplate(c.coverage.districtCountTemplate, row.districtCount)}
                        </p>
                        <span
                          className={
                            isOperational
                              ? "inline-flex w-fit items-center gap-1.5 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground"
                              : "inline-flex w-fit items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
                          }
                        >
                          {!isOperational && <HatchSwatch />}
                          {isOperational ? c.coverage.statusOperational : c.coverage.statusPending}
                        </span>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Consortium -- text only. No partner logos: those need the files
            and written consent from each institution, and a borrowed mark
            would imply an endorsement this copy deliberately does not
            claim (same reasoning as the guided-by strip below). */}
        <section className="border-b border-border px-4 py-12">
          <div className="mx-auto max-w-5xl">
            <h3 className="text-xl font-semibold text-foreground">{c.consortium.title}</h3>
            <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{c.consortium.intro}</p>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {c.consortium.members.map((member) => (
                <li
                  key={member.institution}
                  className="flex items-start gap-2.5 rounded-lg border border-border bg-card px-3.5 py-3 shadow-sm"
                >
                  <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{member.institution}</p>
                    <p className="text-xs text-muted-foreground">
                      {member.country}
                      {member.isLead ? ` · ${c.consortium.leadLabel}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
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

        {/* Developed by -- understated on purpose, placed after the main
            value-prop arc rather than competing with it. The AHRI logo's
            source file has a solid white background baked in, so a white
            card behind it avoids a mismatch halo against the page's
            teal-tinted secondary background. */}
        <section className="border-t border-border bg-secondary/40 px-4 py-10">
          <div className="mx-auto flex max-w-4xl flex-col items-center gap-4 text-center">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {c.backedByLabel}
            </p>
            <a
              href="https://ai.ahri.gov.et/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-20 w-20 items-center justify-center rounded-lg border border-border bg-card p-2 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <div className="relative h-full w-full">
                <Image
                  src="/logos/ahri-logo.jpg"
                  alt="Armauer Hansen Research Institute (AHRI)"
                  fill
                  className="object-contain"
                />
              </div>
            </a>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {c.backedByText}
            </p>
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
              href="https://ai.ahri.gov.et/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-fit items-center gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Image
                src="/logos/ahri-logo.jpg"
                alt="AHRI AI Innovation Lab"
                width={20}
                height={20}
                className="shrink-0 rounded-sm border border-border"
              />
              <span className="font-heading text-sm font-semibold text-foreground underline underline-offset-2">
                AHRI AI Innovation Lab
              </span>
              <span className="text-xs text-muted-foreground">{c.footer.ahriTagline}</span>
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
              href="https://ai.ahri.gov.et/"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {c.footer.contact}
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
  coverage = [],
  updatedHoursAgo = null,
  hasPublishedOutlook = false,
}: {
  user: CurrentUser | null;
  previewMapData?: PreviewFeatureCollection | null;
  coverage?: CountryCoverage[];
  updatedHoursAgo?: number | null;
  hasPublishedOutlook?: boolean;
}) {
  return (
    <LanguageProvider>
      <LandingContent
        user={user}
        previewMapData={previewMapData}
        coverage={coverage}
        updatedHoursAgo={updatedHoursAgo}
        hasPublishedOutlook={hasPublishedOutlook}
      />
    </LanguageProvider>
  );
}

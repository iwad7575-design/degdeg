"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { hasRole, type CurrentUser } from "@/lib/auth/types";
import { LanguageToggle } from "./LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Badge } from "@/components/ui/badge";
import { Legend, type LayerVintages } from "./Legend";
import { LayerControl } from "./LayerControl";
import { RegionPanel, type SelectedRegion } from "./RegionPanel";
import { Skeleton } from "@/components/ui/skeleton";
import type { WoredaProperties } from "./HazardMap";
import type { MapLayerId } from "@/lib/map-layers";

const HazardMap = dynamic(() => import("./HazardMap").then((m) => m.HazardMap), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

type WoredaFeatureCollection = GeoJSON.FeatureCollection<
  GeoJSON.Polygon | GeoJSON.MultiPolygon,
  WoredaProperties
>;

/**
 * A real hydration mismatch (React #418) lived here: without an explicit
 * `timeZone`, `.toLocaleString()` renders in the RUNTIME's local zone --
 * the Vercel server (UTC) and a visitor's browser (whatever zone their
 * device is set to, e.g. EAT) produce two different strings for the same
 * instant, and Next.js's SSR output no longer matches what the client
 * re-renders on hydration. Pinning `timeZone: "UTC"` makes the output
 * deterministic regardless of where it runs; `timeZoneName: "short"`
 * spells that out in the string itself (e.g. "Aug 19, 7:21 AM UTC")
 * instead of leaving the reader to guess which zone "Data as of" means.
 */
function formatDataAsOf(iso: string | null, lang: string, template: string): string | null {
  if (!iso) return null;
  const formatted = new Date(iso).toLocaleString(lang === "so" ? "so" : "en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
  return template.replace("{time}", formatted);
}

function DashboardHeader({
  user,
  lastUpdated,
  reviewQueuePendingCount,
}: {
  user: CurrentUser | null;
  lastUpdated: string | null;
  reviewQueuePendingCount: number;
}) {
  const { lang, t } = useLanguage();
  const dataAsOf = formatDataAsOf(lastUpdated, lang, t.map.dataAsOfTemplate);
  return (
    <header className="flex flex-col gap-2 border-b border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" className="min-w-0">
          <h1 className="truncate font-heading text-lg font-semibold text-foreground">{t.appName}</h1>
          <p className="truncate text-xs text-muted-foreground">
            {dataAsOf ?? t.tagline}
          </p>
        </Link>
        <div className="flex items-center gap-2 sm:hidden">
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </div>

      <nav className="min-w-0 flex flex-1 items-center gap-4 overflow-x-auto text-sm whitespace-nowrap">
        <Link
          href="/advisor"
          className="rounded-md px-1 py-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t.nav.advisor}
        </Link>
        <Link
          href="/frameworks"
          className="rounded-md px-1 py-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t.nav.frameworks}
        </Link>
        {hasRole(user, ["health_officer", "admin"]) && (
          <Link
            href="/advisories"
            className="rounded-md px-1 py-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.advisories}
          </Link>
        )}
        {hasRole(user, ["admin", "health_officer"]) && (
          <Link
            href="/alerts"
            className="rounded-md px-1 py-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.alerts}
          </Link>
        )}
        {hasRole(user, ["health_officer", "admin"]) && (
          <Link
            href="/outlook"
            className="rounded-md px-1 py-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.outlook}
          </Link>
        )}
        {hasRole(user, ["admin", "health_officer"]) && (
          <Link
            href="/admin/hazards"
            className="rounded-md px-1 py-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.admin}
          </Link>
        )}
        {hasRole(user, ["admin", "health_officer"]) && (
          <Link
            href="/admin/outcomes"
            className="rounded-md px-1 py-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.outcomes}
          </Link>
        )}
        {hasRole(user, ["admin"]) && (
          <Link
            href="/admin/review-queue"
            className="flex items-center gap-1.5 rounded-md px-1 py-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.reviewQueue}
            {reviewQueuePendingCount > 0 && (
              <Badge variant="destructive" className="h-5 min-w-5 justify-center px-1">
                {reviewQueuePendingCount}
              </Badge>
            )}
          </Link>
        )}
        {hasRole(user, ["admin"]) && (
          <Link
            href="/admin/ai-logs"
            className="rounded-md px-1 py-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.aiLogs}
          </Link>
        )}
        {hasRole(user, ["admin"]) && (
          <Link
            href="/admin/actions"
            className="rounded-md px-1 py-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.actions}
          </Link>
        )}
      </nav>

      <div className="hidden shrink-0 items-center gap-2 sm:flex">
        <LanguageToggle />
        <UserMenu user={user} />
      </div>
    </header>
  );
}

export function DashboardShell({
  data,
  user,
  lastUpdated,
  reviewQueuePendingCount,
  vintages,
}: {
  data: WoredaFeatureCollection;
  user: CurrentUser | null;
  lastUpdated: string | null;
  reviewQueuePendingCount: number;
  vintages: LayerVintages;
}) {
  const [selectedRegion, setSelectedRegion] = useState<SelectedRegion | null>(null);
  const [activeLayer, setActiveLayer] = useState<MapLayerId>("risk");

  return (
    <LanguageProvider>
      <div className="flex h-dvh flex-col">
        <DashboardHeader
          user={user}
          lastUpdated={lastUpdated}
          reviewQueuePendingCount={reviewQueuePendingCount}
        />
        <div className="relative flex-1">
          <HazardMap data={data} onSelectRegion={setSelectedRegion} activeLayer={activeLayer} />
          <LayerControl activeLayer={activeLayer} onChange={setActiveLayer} />
          <Legend activeLayer={activeLayer} vintages={vintages} />
        </div>
      </div>
      <RegionPanel region={selectedRegion} onClose={() => setSelectedRegion(null)} user={user} />
    </LanguageProvider>
  );
}

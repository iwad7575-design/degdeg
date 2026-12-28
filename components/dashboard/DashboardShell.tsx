"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { formatDateTime } from "@/lib/i18n/formatDate";
import type { Language } from "@/lib/i18n/dictionaries";
import { hasRole, type CurrentUser } from "@/lib/auth/types";
import { LanguageToggle } from "./LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Badge } from "@/components/ui/badge";
import { Legend, type LayerVintages } from "./Legend";
import { LayerControl } from "./LayerControl";
import { CountrySelector } from "./CountrySelector";
import { RegionPanel, type SelectedRegion } from "./RegionPanel";
import { Skeleton } from "@/components/ui/skeleton";
import type { WoredaProperties, CountryFilter } from "./HazardMap";
import { isRuleDrivenLayer, type MapLayerId } from "@/lib/map-layers";
import { HazardLoadError } from "./HazardLoadError";
import { RunFailedNotice, type RunFailure } from "./RunFailedNotice";

const HazardMap = dynamic(() => import("./HazardMap").then((m) => m.HazardMap), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

type WoredaFeatureCollection = GeoJSON.FeatureCollection<
  GeoJSON.Polygon | GeoJSON.MultiPolygon,
  WoredaProperties
>;

/** Null-safe wrapper over lib/i18n/formatDate.ts's shared formatDateTime -- see that function's doc comment for the hydration-mismatch reasoning behind pinning timeZone: "UTC". Extracted there so RegionPanel.tsx's "Forecast as of" line reuses the exact same formatting, not a near-duplicate. */
function formatDataAsOf(iso: string | null, lang: Language, template: string): string | null {
  if (!iso) return null;
  return formatDateTime(iso, lang, template);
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
  hazardLoadFailed,
  runFailure,
}: {
  data: WoredaFeatureCollection;
  user: CurrentUser | null;
  lastUpdated: string | null;
  reviewQueuePendingCount: number;
  vintages: LayerVintages;
  /** Hazard levels (or the districts themselves) could not be read. */
  hazardLoadFailed: boolean;
  runFailure: RunFailure | null;
}) {
  const [selectedRegion, setSelectedRegion] = useState<SelectedRegion | null>(null);
  const [activeLayer, setActiveLayer] = useState<MapLayerId>("risk");
  // Default to ETH, not "all" -- "all" fits bounds across ~50deg of
  // latitude (Ethiopia to South Africa), rendering as a near-empty map of
  // Africa on first load. ETH is the only fully operational country today;
  // "All" (and every other country) stays one click away in CountrySelector.
  const [country, setCountry] = useState<CountryFilter>("ETH");

  // Counted from the features actually loaded, so the note beside the
  // selector can never disagree with what the map is holding.
  const countryCount = new Set(data.features.map((f) => f.properties.countryIso3)).size;

  return (
    <LanguageProvider>
      <div className="flex h-dvh flex-col">
        <DashboardHeader
          user={user}
          lastUpdated={lastUpdated}
          reviewQueuePendingCount={reviewQueuePendingCount}
        />
        {runFailure && !hazardLoadFailed && <RunFailedNotice failure={runFailure} />}
        <div className="relative flex-1">
          <HazardMap data={data} onSelectRegion={setSelectedRegion} activeLayer={activeLayer} country={country} hazardLevelsMissing={hazardLoadFailed} />
          {hazardLoadFailed && (isRuleDrivenLayer(activeLayer) || data.features.length === 0) && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4">
              <div className="pointer-events-auto max-w-sm">
                <HazardLoadError onRetry={() => window.location.reload()} />
              </div>
            </div>
          )}
          <LayerControl activeLayer={activeLayer} onChange={setActiveLayer} />
          <Legend activeLayer={activeLayer} vintages={vintages} />
          <CountrySelector country={country} onChange={setCountry} countryCount={countryCount} />
        </div>
      </div>
      <RegionPanel region={selectedRegion} onClose={() => setSelectedRegion(null)} user={user} />
    </LanguageProvider>
  );
}

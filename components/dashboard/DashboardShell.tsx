"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { hasRole, type CurrentUser } from "@/lib/auth/types";
import { LanguageToggle } from "./LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Legend } from "./Legend";
import { RegionPanel, type SelectedRegion } from "./RegionPanel";
import { Skeleton } from "@/components/ui/skeleton";
import type { WoredaProperties } from "./HazardMap";

const HazardMap = dynamic(() => import("./HazardMap").then((m) => m.HazardMap), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

type WoredaFeatureCollection = GeoJSON.FeatureCollection<
  GeoJSON.Polygon | GeoJSON.MultiPolygon,
  WoredaProperties
>;

function DashboardHeader({ user }: { user: CurrentUser | null }) {
  const { t } = useLanguage();
  return (
    <header className="flex flex-col gap-2 border-b bg-background px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" className="min-w-0">
          <h1 className="truncate text-lg font-semibold">{t.appName}</h1>
          <p className="truncate text-xs text-muted-foreground">{t.tagline}</p>
        </Link>
        <div className="flex items-center gap-2 sm:hidden">
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </div>

      <nav className="flex items-center gap-3 overflow-x-auto text-sm whitespace-nowrap">
        <Link href="/advisor" className="text-muted-foreground hover:text-foreground">
          {t.nav.advisor}
        </Link>
        {hasRole(user, ["health_officer", "admin"]) && (
          <Link href="/advisories" className="text-muted-foreground hover:text-foreground">
            {t.nav.advisories}
          </Link>
        )}
        {hasRole(user, ["admin"]) && (
          <Link href="/admin/hazards" className="text-muted-foreground hover:text-foreground">
            {t.nav.admin}
          </Link>
        )}
      </nav>

      <div className="hidden items-center gap-2 sm:flex">
        <LanguageToggle />
        <UserMenu user={user} />
      </div>
    </header>
  );
}

export function DashboardShell({
  data,
  user,
}: {
  data: WoredaFeatureCollection;
  user: CurrentUser | null;
}) {
  const [selectedRegion, setSelectedRegion] = useState<SelectedRegion | null>(null);

  return (
    <LanguageProvider>
      <div className="flex h-dvh flex-col">
        <DashboardHeader user={user} />
        <div className="relative flex-1">
          <HazardMap data={data} onSelectRegion={setSelectedRegion} />
          <Legend />
        </div>
      </div>
      <RegionPanel region={selectedRegion} onClose={() => setSelectedRegion(null)} />
    </LanguageProvider>
  );
}

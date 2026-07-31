"use client";

import Link from "next/link";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { LEVEL_BADGE_CLASSES, type HazardLevel, type HazardType } from "@/lib/hazard-levels";
import { Badge } from "@/components/ui/badge";
import { HazardForm } from "./HazardForm";
import type { CurrentUser } from "@/lib/auth/types";

type Woreda = { id: string; name_so: string; name_en: string };

type HazardStateRow = {
  region_id: string;
  hazard: HazardType;
  level: HazardLevel;
  source: string;
  valid_from: string;
  needs_review: boolean;
};

function AdminContent({
  woredas,
  hazardStates,
  user,
}: {
  woredas: Woreda[];
  hazardStates: HazardStateRow[];
  user: CurrentUser;
}) {
  const { lang, t } = useLanguage();
  const woredaById = new Map(woredas.map((w) => [w.id, w]));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href="/dashboard"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="truncate font-heading text-lg font-semibold text-foreground">{t.admin.title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </header>

      <HazardForm woredas={woredas} />

      <section>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">
          {t.admin.currentStateTitle}
        </h2>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t.admin.tableRegion}</th>
                <th className="px-3 py-2 font-medium">{t.admin.tableHazard}</th>
                <th className="px-3 py-2 font-medium">{t.admin.tableLevel}</th>
                <th className="px-3 py-2 font-medium">{t.admin.tableSource}</th>
                <th className="px-3 py-2 font-medium">{t.admin.tableValidFrom}</th>
                <th className="px-3 py-2 font-medium">{t.admin.tableNeedsReview}</th>
              </tr>
            </thead>
            <tbody>
              {hazardStates.map((row) => {
                const woreda = woredaById.get(row.region_id);
                return (
                  <tr key={`${row.region_id}-${row.hazard}`} className="border-t border-border">
                    <td className="px-3 py-2 text-foreground">
                      {woreda ? (lang === "so" ? woreda.name_so : woreda.name_en) : row.region_id}
                    </td>
                    <td className="px-3 py-2 text-foreground">{t.hazard[row.hazard]}</td>
                    <td className="px-3 py-2">
                      <Badge variant="secondary" className={LEVEL_BADGE_CLASSES[row.level]}>
                        {t.level[row.level]}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{row.source}</td>
                    <td className="px-3 py-2 text-muted-foreground">{row.valid_from.slice(0, 10)}</td>
                    <td className="px-3 py-2">
                      {row.needs_review && (
                        <TriangleAlert
                          className="h-4 w-4 text-destructive"
                          aria-label={t.admin.tableNeedsReview}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function AdminHazardsShell(props: {
  woredas: Woreda[];
  hazardStates: HazardStateRow[];
  user: CurrentUser;
}) {
  return (
    <LanguageProvider>
      <AdminContent {...props} />
    </LanguageProvider>
  );
}

"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Badge } from "@/components/ui/badge";
import { LEVEL_ICONS } from "@/lib/hazard-icons";
import { HAZARD_LEVELS, LEVEL_BADGE_CLASSES, type HazardLevel } from "@/lib/hazard-levels";
import { ALERT_EVENT_TYPES, type AlertEventType } from "@/lib/alerts";
import type { CurrentUser } from "@/lib/auth/types";
import type { Dictionary } from "@/lib/i18n/dictionaries";

type AlertRow = {
  id: string;
  region_id: string;
  disease: string;
  hazard: "drought" | "flood";
  level: HazardLevel;
  window_start: string;
  window_end: string;
  status: AlertEventType;
  status_at: string | null;
  created_at: string;
};

type Woreda = { id: string; name_so: string; name_en: string };
type Filters = { status?: string; level?: string; region?: string; date?: string };

const STATUS_KEYS: Record<AlertEventType, keyof Dictionary["alerts"]> = {
  created: "statusCreated",
  sent: "statusSent",
  received: "statusReceived",
  acknowledged: "statusAcknowledged",
  action_taken: "statusActionTaken",
  outcome_recorded: "statusOutcomeRecorded",
};

function formatAge(createdAt: string, t: Dictionary): string {
  const ms = Date.now() - new Date(createdAt).getTime();
  const hours = Math.floor(ms / (60 * 60 * 1000));
  if (hours < 1) return t.alerts.ageJustNow;
  if (hours < 24) return t.alerts.ageHoursTemplate.replace("{hours}", String(hours));
  return t.alerts.ageDaysTemplate.replace("{days}", String(Math.floor(hours / 24)));
}

function AlertsContent({
  alerts,
  woredas,
  user,
  filters,
}: {
  alerts: AlertRow[];
  woredas: Woreda[];
  user: CurrentUser;
  filters: Filters;
}) {
  const { lang, t } = useLanguage();
  const woredaById = new Map(woredas.map((w) => [w.id, w]));

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href="/dashboard"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="truncate font-heading text-lg font-semibold text-foreground">{t.alerts.title}</h1>
            <p className="truncate text-xs text-muted-foreground">{t.alerts.subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {user.role === "admin" && (
            <Link
              href="/admin/hazards"
              className="rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t.nav.admin}
            </Link>
          )}
          <Link
            href="/admin/outcomes"
            className="rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.outcomes}
          </Link>
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </header>

      <Link
        href="/frameworks"
        className="w-fit text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {t.alerts.frameworkFraming}
      </Link>

      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm text-muted-foreground">
          {t.alerts.filterStatus}
          <select
            name="status"
            defaultValue={filters.status ?? ""}
            className="h-9 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
          >
            <option value="">{t.alerts.filterAllStatuses}</option>
            {ALERT_EVENT_TYPES.map((s) => (
              <option key={s} value={s}>
                {t.alerts[STATUS_KEYS[s]]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted-foreground">
          {t.alerts.filterLevel}
          <select
            name="level"
            defaultValue={filters.level ?? ""}
            className="h-9 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
          >
            <option value="">{t.alerts.filterAllLevels}</option>
            {HAZARD_LEVELS.map((level) => (
              <option key={level} value={level}>
                {t.level[level]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted-foreground">
          {t.alerts.filterWoreda}
          <select
            name="region"
            defaultValue={filters.region ?? ""}
            className="h-9 max-w-40 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
          >
            <option value="">{t.alerts.filterAllWoredas}</option>
            {woredas.map((w) => (
              <option key={w.id} value={w.id}>
                {lang === "so" ? w.name_so : w.name_en}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted-foreground">
          {t.alerts.filterDate}
          <input
            type="date"
            name="date"
            defaultValue={filters.date ?? ""}
            className="h-9 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
          />
        </label>
        <button
          type="submit"
          className="h-9 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t.alerts.applyFilters}
        </button>
      </form>

      {alerts.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.alerts.empty}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t.alerts.tableWoreda}</th>
                <th className="px-3 py-2 font-medium">{t.alerts.tableRisk}</th>
                <th className="px-3 py-2 font-medium">{t.alerts.tableLevel}</th>
                <th className="px-3 py-2 font-medium">{t.alerts.tableWindow}</th>
                <th className="px-3 py-2 font-medium">{t.alerts.tableStatus}</th>
                <th className="px-3 py-2 font-medium">{t.alerts.tableAge}</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {alerts.map((alert) => {
                const woreda = woredaById.get(alert.region_id);
                const Icon = LEVEL_ICONS[alert.level];
                return (
                  <tr key={alert.id} className="border-t border-border">
                    <td className="px-3 py-2 text-foreground">
                      {woreda ? (lang === "so" ? woreda.name_so : woreda.name_en) : alert.region_id}
                    </td>
                    <td className="px-3 py-2 text-foreground">{alert.disease}</td>
                    <td className="px-3 py-2">
                      <Badge variant="secondary" className={`gap-1 py-1 ${LEVEL_BADGE_CLASSES[alert.level]}`}>
                        <Icon className="h-3 w-3 shrink-0" aria-hidden />
                        {t.level[alert.level]}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {alert.window_start} → {alert.window_end}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant={alert.status === "created" ? "outline" : "secondary"}>
                        {t.alerts[STATUS_KEYS[alert.status]]}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{formatAge(alert.created_at, t)}</td>
                    <td className="px-3 py-2 text-right">
                      <Link
                        href={`/alerts/${alert.id}`}
                        className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {t.alerts.viewDetail}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AlertsShell(props: {
  alerts: AlertRow[];
  woredas: Woreda[];
  user: CurrentUser;
  filters: Filters;
}) {
  return (
    <LanguageProvider>
      <AlertsContent {...props} />
    </LanguageProvider>
  );
}

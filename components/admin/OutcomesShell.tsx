"use client";

import { useActionState, useMemo } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { UserMenu } from "@/components/nav/UserMenu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  createHealthOutcome,
  importHealthOutcomesCsv,
  type CreateOutcomeState,
  type ImportCsvState,
} from "@/app/admin/outcomes/actions";
import type { CurrentUser } from "@/lib/auth/types";

type Woreda = { id: string; name_so: string; name_en: string };

type OutcomeRow = {
  id: string;
  region_id: string;
  disease: string;
  period_start: string;
  period_end: string;
  case_count: number | null;
  admission_count: number | null;
  death_count: number | null;
  confirmed: boolean | null;
  confirmation_basis: string | null;
  data_source: string;
  source_reference: string | null;
  reported_at: string | null;
  entered_at: string;
  notes: string | null;
};

type Filters = { region?: string; disease?: string; date?: string };

const initialCreateState: CreateOutcomeState = { status: "idle" };
const initialImportState: ImportCsvState = { status: "idle" };

const fieldClass =
  "h-11 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring/50";
const labelClass = "text-sm font-medium";

function OutcomeForm({ woredas }: { woredas: Woreda[] }) {
  const { lang, t } = useLanguage();
  const [state, formAction, pending] = useActionState(createHealthOutcome, initialCreateState);

  const sortedWoredas = useMemo(
    () =>
      [...woredas].sort((a, b) =>
        (lang === "so" ? a.name_so : a.name_en).localeCompare(lang === "so" ? b.name_so : b.name_en),
      ),
    [woredas, lang],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t.outcomes.formTitle}</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="region_id" className={labelClass}>
              {t.outcomes.formRegion}
            </label>
            <select id="region_id" name="region_id" required className={fieldClass}>
              {sortedWoredas.map((w) => (
                <option key={w.id} value={w.id}>
                  {lang === "so" ? w.name_so : w.name_en}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="disease" className={labelClass}>
              {t.outcomes.formDisease}
            </label>
            <input
              id="disease"
              name="disease"
              required
              placeholder={t.outcomes.formDiseasePlaceholder}
              className={fieldClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="period_start" className={labelClass}>
                {t.outcomes.formPeriodStart}
              </label>
              <input id="period_start" name="period_start" type="date" required className={fieldClass} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="period_end" className={labelClass}>
                {t.outcomes.formPeriodEnd}
              </label>
              <input id="period_end" name="period_end" type="date" required className={fieldClass} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="case_count" className={labelClass}>
                {t.outcomes.formCaseCount}
              </label>
              <input id="case_count" name="case_count" type="number" min={0} className={fieldClass} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="admission_count" className={labelClass}>
                {t.outcomes.formAdmissionCount}
              </label>
              <input id="admission_count" name="admission_count" type="number" min={0} className={fieldClass} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="death_count" className={labelClass}>
                {t.outcomes.formDeathCount}
              </label>
              <input id="death_count" name="death_count" type="number" min={0} className={fieldClass} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="confirmed" className={labelClass}>
                {t.outcomes.formConfirmed}
              </label>
              <select id="confirmed" name="confirmed" defaultValue="" className={fieldClass}>
                <option value="">{t.outcomes.formConfirmedUnspecified}</option>
                <option value="true">{t.outcomes.formConfirmedYes}</option>
                <option value="false">{t.outcomes.formConfirmedNo}</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="confirmation_basis" className={labelClass}>
                {t.outcomes.formConfirmationBasis}
              </label>
              <input
                id="confirmation_basis"
                name="confirmation_basis"
                placeholder={t.outcomes.formConfirmationBasisPlaceholder}
                className={fieldClass}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="data_source" className={labelClass}>
              {t.outcomes.formDataSource}
            </label>
            <input
              id="data_source"
              name="data_source"
              required
              placeholder={t.outcomes.formDataSourcePlaceholder}
              className={fieldClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="source_reference" className={labelClass}>
                {t.outcomes.formSourceReference}
              </label>
              <input id="source_reference" name="source_reference" className={fieldClass} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reported_at" className={labelClass}>
                {t.outcomes.formReportedAt}
              </label>
              <input id="reported_at" name="reported_at" type="date" className={fieldClass} />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="notes" className={labelClass}>
              {t.outcomes.formNotes}
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={2}
              className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring/50"
            />
          </div>

          <Button type="submit" className="h-11" disabled={pending}>
            {pending ? t.outcomes.submitting : t.outcomes.submit}
          </Button>

          {state.status === "success" && (
            <p className="text-sm text-success" role="status">
              {t.outcomes.success}
            </p>
          )}
          {state.status === "error" && (
            <p className="text-sm text-destructive" role="alert">
              {state.message}
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

function CsvImportForm() {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(importHealthOutcomesCsv, initialImportState);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t.outcomes.csvImportTitle}</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">{t.outcomes.csvImportHint}</p>
          <textarea
            name="csv"
            rows={5}
            placeholder={t.outcomes.csvImportPlaceholder}
            className="rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs text-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring/50"
          />
          <Button type="submit" variant="outline" className="h-10 w-fit" disabled={pending}>
            {pending ? t.outcomes.csvImportSubmitting : t.outcomes.csvImportSubmit}
          </Button>
          {state.status === "success" && (
            <div className="text-sm">
              <p className="text-success">
                {t.outcomes.csvImportSuccessTemplate.replace("{count}", String(state.inserted))}
              </p>
              {state.skipped.length > 0 && (
                <div className="mt-1 text-destructive">
                  <p>{t.outcomes.csvImportSkippedTemplate.replace("{count}", String(state.skipped.length))}</p>
                  <ul className="ml-4 list-disc">
                    {state.skipped.map((s) => (
                      <li key={`${s.line}-${s.reason}`}>{`Line ${s.line}: ${s.reason}`}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          {state.status === "error" && (
            <p className="text-sm text-destructive" role="alert">
              {state.message}
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

function OutcomesTable({ outcomes, woredas }: { outcomes: OutcomeRow[]; woredas: Woreda[] }) {
  const { lang, t } = useLanguage();
  const woredaById = new Map(woredas.map((w) => [w.id, w]));

  if (outcomes.length === 0) {
    return <p className="text-sm text-muted-foreground">{t.outcomes.empty}</p>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">{t.outcomes.tableWoreda}</th>
            <th className="px-3 py-2 font-medium">{t.outcomes.tableDisease}</th>
            <th className="px-3 py-2 font-medium">{t.outcomes.tablePeriod}</th>
            <th className="px-3 py-2 font-medium">{t.outcomes.tableCases}</th>
            <th className="px-3 py-2 font-medium">{t.outcomes.tableAdmissions}</th>
            <th className="px-3 py-2 font-medium">{t.outcomes.tableDeaths}</th>
            <th className="px-3 py-2 font-medium">{t.outcomes.tableConfirmed}</th>
            <th className="px-3 py-2 font-medium">{t.outcomes.tableSource}</th>
            <th className="px-3 py-2 font-medium">{t.outcomes.tableEnteredAt}</th>
          </tr>
        </thead>
        <tbody>
          {outcomes.map((row) => {
            const woreda = woredaById.get(row.region_id);
            return (
              <tr key={row.id} className="border-t border-border">
                <td className="px-3 py-2 text-foreground">
                  {woreda ? (lang === "so" ? woreda.name_so : woreda.name_en) : row.region_id}
                </td>
                <td className="px-3 py-2 text-foreground">{row.disease}</td>
                <td className="px-3 py-2 text-muted-foreground">
                  {row.period_start} → {row.period_end}
                </td>
                <td className="px-3 py-2 text-muted-foreground">{row.case_count ?? "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">{row.admission_count ?? "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">{row.death_count ?? "—"}</td>
                <td className="px-3 py-2">
                  {row.confirmed === null ? (
                    <span className="text-xs text-muted-foreground">{t.outcomes.unspecified}</span>
                  ) : (
                    <Badge variant={row.confirmed ? "secondary" : "outline"}>
                      {row.confirmed ? t.outcomes.formConfirmedYes : t.outcomes.formConfirmedNo}
                    </Badge>
                  )}
                  {row.confirmation_basis && (
                    <p className="mt-0.5 text-[10px] text-muted-foreground">{row.confirmation_basis}</p>
                  )}
                </td>
                <td className="px-3 py-2 text-muted-foreground">{row.data_source}</td>
                <td className="px-3 py-2 text-muted-foreground">{row.entered_at.slice(0, 10)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function OutcomesContent({
  outcomes,
  woredas,
  user,
  filters,
}: {
  outcomes: OutcomeRow[];
  woredas: Woreda[];
  user: CurrentUser;
  filters: Filters;
}) {
  const { lang, t } = useLanguage();

  const sortedWoredas = useMemo(
    () =>
      [...woredas].sort((a, b) =>
        (lang === "so" ? a.name_so : a.name_en).localeCompare(lang === "so" ? b.name_so : b.name_en),
      ),
    [woredas, lang],
  );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href="/admin/hazards"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="truncate font-heading text-lg font-semibold text-foreground">{t.outcomes.title}</h1>
            <p className="truncate text-xs text-muted-foreground">{t.outcomes.subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/alerts"
            className="rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.nav.alerts}
          </Link>
          {user.role === "admin" && (
            <Link
              href="/admin/actions"
              className="rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t.nav.actions}
            </Link>
          )}
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </header>

      {woredas.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {/* health_officer with no region_id assigned yet -- nothing to enter against. */}
          {t.advisories.noRegionAssigned}
        </p>
      ) : (
        <>
          <OutcomeForm woredas={woredas} />
          <CsvImportForm />
        </>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">{t.outcomes.tableTitle}</h2>

        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm text-muted-foreground">
            {t.outcomes.filterRegion}
            <select
              name="region"
              defaultValue={filters.region ?? ""}
              className="h-9 max-w-40 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
            >
              <option value="">{t.outcomes.filterAllRegions}</option>
              {sortedWoredas.map((w) => (
                <option key={w.id} value={w.id}>
                  {lang === "so" ? w.name_so : w.name_en}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-muted-foreground">
            {t.outcomes.filterDisease}
            <input
              type="text"
              name="disease"
              defaultValue={filters.disease ?? ""}
              placeholder={t.outcomes.filterDiseasePlaceholder}
              className="h-9 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm text-muted-foreground">
            {t.outcomes.filterDate}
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
            {t.outcomes.applyFilters}
          </button>
        </form>

        <OutcomesTable outcomes={outcomes} woredas={woredas} />
      </section>
    </div>
  );
}

export function OutcomesShell(props: {
  outcomes: OutcomeRow[];
  woredas: Woreda[];
  user: CurrentUser;
  filters: Filters;
}) {
  return (
    <LanguageProvider>
      <OutcomesContent {...props} />
    </LanguageProvider>
  );
}

"use client";

import { useActionState, useMemo } from "react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { HAZARD_LEVELS, HAZARD_TYPES } from "@/lib/hazard-levels";
import { createManualHazardState, type CreateManualHazardStateState } from "@/app/admin/hazards/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Woreda = { id: string; name_so: string; name_en: string };

const initialState: CreateManualHazardStateState = { status: "idle" };

function todayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function HazardForm({ woredas }: { woredas: Woreda[] }) {
  const { lang, t } = useLanguage();
  const [state, formAction, pending] = useActionState(createManualHazardState, initialState);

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
        <CardTitle className="text-base">{t.admin.subtitle}</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="region_id" className="text-sm font-medium">
              {t.admin.formRegion}
            </label>
            <select
              id="region_id"
              name="region_id"
              required
              className="h-11 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring/50"
            >
              {sortedWoredas.map((woreda) => (
                <option key={woreda.id} value={woreda.id}>
                  {lang === "so" ? woreda.name_so : woreda.name_en}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="hazard" className="text-sm font-medium">
                {t.admin.formHazard}
              </label>
              <select
                id="hazard"
                name="hazard"
                required
                className="h-11 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring/50"
              >
                {HAZARD_TYPES.map((hazard) => (
                  <option key={hazard} value={hazard}>
                    {t.hazard[hazard]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="level" className="text-sm font-medium">
                {t.admin.formLevel}
              </label>
              <select
                id="level"
                name="level"
                required
                className="h-11 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring/50"
              >
                {HAZARD_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {t.level[level]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="valid_from" className="text-sm font-medium">
                {t.admin.formValidFrom}
              </label>
              <input
                id="valid_from"
                name="valid_from"
                type="date"
                required
                defaultValue={todayIso()}
                className="h-11 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring/50"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="valid_to" className="text-sm font-medium">
                {t.admin.formValidTo}
              </label>
              <input
                id="valid_to"
                name="valid_to"
                type="date"
                required
                defaultValue={todayIso(14)}
                className="h-11 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring/50"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="reasoning" className="text-sm font-medium">
              {t.admin.formReasoning}
            </label>
            <textarea
              id="reasoning"
              name="reasoning"
              rows={2}
              placeholder={t.admin.formReasoningPlaceholder}
              className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring/50"
            />
          </div>

          <Button type="submit" className="h-11" disabled={pending}>
            {pending ? t.admin.submitting : t.admin.submit}
          </Button>

          {state.status === "success" && (
            <p className="text-sm text-success" role="status">{t.admin.success}</p>
          )}
          {state.status === "error" && (
            <p className="text-sm text-destructive" role="alert">{state.message}</p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const outcomeSchema = z
  .object({
    region_id: z.string().uuid(),
    disease: z.string().min(1),
    period_start: z.string().min(1),
    period_end: z.string().min(1),
    case_count: z.coerce.number().int().min(0).nullable(),
    admission_count: z.coerce.number().int().min(0).nullable(),
    death_count: z.coerce.number().int().min(0).nullable(),
    confirmed: z.enum(["", "true", "false"]).transform((v) => (v === "" ? null : v === "true")),
    confirmation_basis: z.string().optional(),
    data_source: z.string().min(1),
    source_reference: z.string().optional(),
    reported_at: z.string().optional(),
    notes: z.string().optional(),
  })
  .refine((data) => data.period_end >= data.period_start, {
    message: "Period end must be on or after period start.",
    path: ["period_end"],
  });

export type CreateOutcomeState = { status: "idle" | "success" | "error"; message?: string };

/**
 * Manual single-row entry -- the realistic first path, per point 3 of the
 * Section E spec: surveillance data arrives as PDFs/spreadsheets from the
 * health bureau, not an API. health_outcomes_admin_all /
 * health_outcomes_health_officer_insert (RLS) are what actually enforce
 * who can write and to which region; this only shapes/validates the input.
 */
export async function createHealthOutcome(
  _prevState: CreateOutcomeState,
  formData: FormData,
): Promise<CreateOutcomeState> {
  const parsed = outcomeSchema.safeParse({
    region_id: formData.get("region_id"),
    disease: formData.get("disease"),
    period_start: formData.get("period_start"),
    period_end: formData.get("period_end"),
    case_count: formData.get("case_count") || null,
    admission_count: formData.get("admission_count") || null,
    death_count: formData.get("death_count") || null,
    confirmed: formData.get("confirmed") ?? "",
    confirmation_basis: formData.get("confirmation_basis") || undefined,
    data_source: formData.get("data_source"),
    source_reference: formData.get("source_reference") || undefined,
    reported_at: formData.get("reported_at") || undefined,
    notes: formData.get("notes") || undefined,
  });

  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues.map((issue) => issue.message).join(" ") };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: "error", message: "Not signed in." };

  const { error } = await supabase.from("health_outcomes").insert({
    ...parsed.data,
    reported_at: parsed.data.reported_at || null,
    entered_by: user.id,
  });

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/admin/outcomes");

  return { status: "success" };
}

export type ImportCsvState =
  | { status: "idle" }
  | { status: "success"; inserted: number; skipped: { line: number; reason: string }[] }
  | { status: "error"; message: string };

const CSV_COLUMNS = [
  "region",
  "disease",
  "period_start",
  "period_end",
  "case_count",
  "admission_count",
  "death_count",
  "confirmed",
  "confirmation_basis",
  "data_source",
  "source_reference",
  "reported_at",
  "notes",
] as const;

/** Minimal CSV line split -- handles simple double-quoted fields (with ""-escaped quotes), good enough for a spreadsheet export. Not a general-purpose CSV parser. */
function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      fields.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  fields.push(current.trim());
  return fields;
}

/**
 * Simple paste-a-CSV import for bulk-entering a PHEM weekly report table
 * without one form submission per row. Region is matched by name (so or
 * en, case-insensitive) against the regions table rather than requiring a
 * raw region_id in the CSV, since that's what a health bureau spreadsheet
 * would actually contain. Every row still goes through the same
 * validation as the single-row form -- no CSV row is inserted unvalidated.
 */
export async function importHealthOutcomesCsv(
  _prevState: ImportCsvState,
  formData: FormData,
): Promise<ImportCsvState> {
  const csvText = String(formData.get("csv") ?? "").trim();
  if (!csvText) {
    return { status: "error", message: "No CSV text provided." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: "error", message: "Not signed in." };

  const { data: regions } = await supabase.from("regions").select("id, name_so, name_en").eq("level", "woreda");
  const regionByName = new Map<string, string>();
  for (const region of regions ?? []) {
    regionByName.set(region.name_so.trim().toLowerCase(), region.id);
    regionByName.set(region.name_en.trim().toLowerCase(), region.id);
  }

  const lines = csvText.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) {
    return { status: "error", message: "CSV needs a header row plus at least one data row." };
  }

  const header = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const missingColumns = ["region", "disease", "period_start", "period_end", "data_source"].filter(
    (required) => !header.includes(required),
  );
  if (missingColumns.length > 0) {
    return { status: "error", message: `CSV is missing required column(s): ${missingColumns.join(", ")}` };
  }

  const rowsToInsert: Record<string, unknown>[] = [];
  const skipped: { line: number; reason: string }[] = [];

  for (let i = 1; i < lines.length; i++) {
    const lineNumber = i + 1;
    const values = splitCsvLine(lines[i]);
    const raw: Record<string, string> = {};
    header.forEach((col, idx) => {
      if ((CSV_COLUMNS as readonly string[]).includes(col)) raw[col] = values[idx]?.trim() ?? "";
    });

    const regionId = regionByName.get((raw.region ?? "").toLowerCase());
    if (!regionId) {
      skipped.push({ line: lineNumber, reason: `Unrecognized region "${raw.region}"` });
      continue;
    }

    const parsed = outcomeSchema.safeParse({
      region_id: regionId,
      disease: raw.disease,
      period_start: raw.period_start,
      period_end: raw.period_end,
      case_count: raw.case_count || null,
      admission_count: raw.admission_count || null,
      death_count: raw.death_count || null,
      confirmed: raw.confirmed === "true" || raw.confirmed === "false" ? raw.confirmed : "",
      confirmation_basis: raw.confirmation_basis || undefined,
      data_source: raw.data_source,
      source_reference: raw.source_reference || undefined,
      reported_at: raw.reported_at || undefined,
      notes: raw.notes || undefined,
    });

    if (!parsed.success) {
      skipped.push({ line: lineNumber, reason: parsed.error.issues.map((issue) => issue.message).join(" ") });
      continue;
    }

    rowsToInsert.push({
      ...parsed.data,
      reported_at: parsed.data.reported_at || null,
      entered_by: user.id,
    });
  }

  if (rowsToInsert.length === 0) {
    return { status: "success", inserted: 0, skipped };
  }

  const { error, count } = await supabase
    .from("health_outcomes")
    .insert(rowsToInsert, { count: "exact" });

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/admin/outcomes");

  return { status: "success", inserted: count ?? rowsToInsert.length, skipped };
}

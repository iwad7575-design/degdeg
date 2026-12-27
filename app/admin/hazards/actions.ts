"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { HAZARD_LEVELS, HAZARD_TYPES } from "@/lib/hazard-levels";

const manualHazardSchema = z
  .object({
    region_id: z.string().uuid(),
    hazard: z.enum(HAZARD_TYPES),
    level: z.enum(HAZARD_LEVELS),
    valid_from: z.string().min(1),
    valid_to: z.string().min(1),
    reasoning: z.string().optional(),
  })
  .refine((data) => data.valid_to >= data.valid_from, {
    message: "Valid-to date must be on or after valid-from date.",
    path: ["valid_to"],
  });

export type CreateManualHazardStateState = {
  status: "idle" | "success" | "error";
  message?: string;
};

/**
 * Inserts a manually-entered hazard_state (source='manual') via the
 * session-scoped client — the hazard_states_admin_write RLS policy (MS2)
 * is what actually enforces admin-only writes here, not application code.
 * The page itself also redirects non-admins away (belt and suspenders).
 */
export async function createManualHazardState(
  _prevState: CreateManualHazardStateState,
  formData: FormData,
): Promise<CreateManualHazardStateState> {
  const parsed = manualHazardSchema.safeParse({
    region_id: formData.get("region_id"),
    hazard: formData.get("hazard"),
    level: formData.get("level"),
    valid_from: formData.get("valid_from"),
    valid_to: formData.get("valid_to"),
    reasoning: formData.get("reasoning") || undefined,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues.map((issue) => issue.message).join(" "),
    };
  }

  const supabase = await createClient();

  // Server-side enforcement of the multi-country demo layer's constraint:
  // a pending-co-design region gets no hazard level at all, including a
  // hand-entered one -- "no hazard level" is meant as an actual invariant,
  // not just "no automated one." See regions.rules_status.
  const { data: region, error: regionError } = await supabase
    .from("regions")
    .select("rules_status")
    .eq("id", parsed.data.region_id)
    .single();
  if (regionError) {
    return { status: "error", message: regionError.message };
  }
  if (region?.rules_status === "pending_codesign") {
    return {
      status: "error",
      message: "Hazard rules for this region are pending national co-design — a hazard level can't be recorded yet.",
    };
  }

  const { error } = await supabase.from("hazard_states").insert({
    region_id: parsed.data.region_id,
    hazard: parsed.data.hazard,
    level: parsed.data.level,
    source: "manual",
    confidence: null,
    reasoning: parsed.data.reasoning ?? null,
    valid_from: parsed.data.valid_from,
    valid_to: parsed.data.valid_to,
    // A human entered this directly — already reviewed by definition.
    needs_review: false,
  });

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/dashboard");
  revalidatePath("/admin/hazards");

  return { status: "success", message: "Hazard state recorded." };
}

export type ReviewDecision = "confirmed" | "rejected";
export type ReviewHazardStatesResult = { status: "success" } | { status: "error"; message: string };

/**
 * P0-1: the confirm/reject action rule 3 was missing. Session-scoped client
 * — hazard_states_health_officer_review / hazard_states_admin_write (and the
 * health_risks equivalents) are what actually enforce that only admin/
 * health_officer can call this; a viewer/drm calling it gets a clean
 * RLS-violation error back.
 *
 * Cascades the same decision to health_risks derived from these hazard
 * rows, with one asymmetry: confirming a hazard does NOT force-clear an
 * emergency-level health risk's own needs_review — that extra caution was
 * deliberately independent of the parent hazard's flag (set at insert time
 * whenever risk_level = 'emergency', regardless of the hazard's own
 * confidence), so it still needs its own explicit review. Rejecting has no
 * such carve-out: if the underlying hazard assessment is wrong, nothing
 * derived from it should publish, emergency-level or not.
 */
export async function reviewHazardStates(
  ids: string[],
  decision: ReviewDecision,
): Promise<ReviewHazardStatesResult> {
  if (ids.length === 0) {
    return { status: "error", message: "No rows selected." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Not signed in." };
  }

  const decisionFields = {
    needs_review: decision === "rejected",
    review_decision: decision,
    confirmed_by: user.id,
    confirmed_at: new Date().toISOString(),
  };

  // Only rows still waiting: the daily run may have superseded one while this
  // page was open, and confirming that would publish an outdated assessment.
  const { data: decided, error: hazardError } = await supabase
    .from("hazard_states")
    .update(decisionFields)
    .in("id", ids)
    .is("review_decision", null)
    .select("id");
  if (hazardError) {
    return { status: "error", message: hazardError.message };
  }
  const decidedIds = (decided ?? []).map((row) => row.id as string);

  let cascadeQuery = supabase
    .from("health_risks")
    .update(decisionFields)
    .in("derived_from_hazard_id", decidedIds);
  if (decision === "confirmed") {
    cascadeQuery = cascadeQuery.neq("risk_level", "emergency");
  }
  const { error: cascadeError } = await cascadeQuery;
  if (cascadeError) {
    return { status: "error", message: cascadeError.message };
  }

  revalidatePath("/dashboard");
  revalidatePath("/admin/hazards");

  if (decidedIds.length < ids.length) {
    return {
      status: "error",
      message: `${ids.length - decidedIds.length} of ${ids.length} not changed: already decided, or replaced by a newer assessment. Reload the page.`,
    };
  }
  return { status: "success" };
}

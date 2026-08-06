"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { HazardLevel } from "@/lib/hazard-levels";

export type UpdateActionFields = {
  responsible_actor: string | null;
  timeframe: string | null;
  min_level: HazardLevel | null;
};

export type UpdateActionResult = { status: "success" } | { status: "error"; message: string };

/**
 * Knowledge-base curation (Section C), same admin-only tier as editing
 * impact_rules itself -- not a review-decision workflow, so unlike
 * reviewHazardStates() there's no confirmed_by/confirmed_at to record.
 * Session-scoped client: recommended_actions_admin_write (RLS) is what
 * actually restricts this to admins.
 */
export async function updateRecommendedAction(
  id: string,
  fields: UpdateActionFields,
): Promise<UpdateActionResult> {
  const supabase = await createClient();

  const { error } = await supabase
    .from("recommended_actions")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/admin/actions");
  revalidatePath("/dashboard");

  return { status: "success" };
}

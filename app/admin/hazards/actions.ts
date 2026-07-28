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

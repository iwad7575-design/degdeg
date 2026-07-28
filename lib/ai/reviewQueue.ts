import "server-only";
import { createAdminClient } from "../supabase/admin";
import type { AIStage } from "./log";

export type ReviewQueueInput = {
  stage: AIStage;
  regionId: string | null;
  reason: string;
  payload: unknown;
};

/**
 * Rule 2 (structured output validation): AI output that fails schema or
 * grounding checks after one retry lands here instead of hazard_states /
 * health_risks, for an admin to review.
 */
export async function enqueueReview(input: ReviewQueueInput): Promise<string> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("review_queue")
    .insert({
      stage: input.stage,
      region_id: input.regionId,
      reason: input.reason,
      payload: input.payload,
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(`Failed to enqueue review: ${error?.message ?? "no row returned"}`);
  }

  return data.id as string;
}

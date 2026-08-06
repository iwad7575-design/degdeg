"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type ReviewQueueResolution = "resolved" | "dismissed";
export type ResolveReviewQueueResult = { status: "success" } | { status: "error"; message: string };

/**
 * P0-2: resolve/dismiss action for the review_queue admin view.
 * Session-scoped client -- the review_queue_admin_only RLS policy (MS3) is
 * what actually restricts this to admins; a non-admin calling it gets a
 * clean RLS-violation error back rather than the app silently no-op'ing.
 */
export async function resolveReviewQueueItem(
  id: string,
  resolution: ReviewQueueResolution,
): Promise<ResolveReviewQueueResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Not signed in." };
  }

  const { error } = await supabase
    .from("review_queue")
    .update({
      status: resolution,
      resolved_by: user.id,
      resolved_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/admin/review-queue");

  return { status: "success" };
}

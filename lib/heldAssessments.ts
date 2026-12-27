import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { retryOnce } from "@/lib/supabase/retryOnce";
import type { HazardType, HeldStatus } from "@/lib/hazard-levels";

type HeldRow = { region_id: string; hazard: HazardType; review_decision: string | null };

/**
 * Districts whose newest assessment is not published. Public pages show the last
 * published level there and must say that a newer one exists.
 *
 * Reads with the service role because RLS hides held rows from visitors. Only
 * the status leaves this function: never select or return the held level.
 *
 * If this fails, a caller must treat the hazard levels as not loaded, because it
 * cannot tell which of them are out of date.
 */
export async function getHeldAssessments(): Promise<{
  failed: boolean;
  statusOf: (regionId: string, hazard: HazardType) => HeldStatus | null;
}> {
  const admin = createAdminClient();
  const { data, error } = await retryOnce("held assessments", (signal) =>
    admin
      .from("latest_hazard_states")
      .select("region_id, hazard, review_decision")
      .eq("needs_review", true)
      .abortSignal(signal),
  );
  const held = new Map(
    ((data ?? []) as HeldRow[]).map((row): [string, HeldStatus] => [
      `${row.region_id}:${row.hazard}`,
      row.review_decision === "rejected" ? "rejected" : "pending",
    ]),
  );
  return { failed: error !== null, statusOf: (regionId, hazard) => held.get(`${regionId}:${hazard}`) ?? null };
}

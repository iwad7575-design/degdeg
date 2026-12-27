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
  /** Region of each assessment waiting for review; a region appears once per hazard. */
  pendingRegionIds: string[];
}> {
  const admin = createAdminClient();
  const { data, error } = await retryOnce("held assessments", (signal) =>
    admin
      .from("latest_hazard_states")
      .select("region_id, hazard, review_decision")
      .eq("needs_review", true)
      .abortSignal(signal),
  );
  const rows = (data ?? []) as HeldRow[];
  const held = new Map(
    rows.map((row): [string, HeldStatus] => [
      `${row.region_id}:${row.hazard}`,
      row.review_decision === "rejected" ? "rejected" : "pending",
    ]),
  );
  return {
    failed: error !== null,
    statusOf: (regionId, hazard) => held.get(`${regionId}:${hazard}`) ?? null,
    pendingRegionIds: rows.filter((row) => row.review_decision !== "rejected").map((row) => row.region_id),
  };
}

/**
 * How many of these regions' newest assessments are waiting for review. Null if
 * that could not be read: the caller must then stop, because text written
 * without the count would look complete.
 */
export async function countHeldWarnings(regionIds: string[]): Promise<number | null> {
  const { failed, pendingRegionIds } = await getHeldAssessments();
  if (failed) return null;
  const wanted = new Set(regionIds);
  return pendingRegionIds.filter((id) => wanted.has(id)).length;
}

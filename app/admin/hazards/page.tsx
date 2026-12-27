import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { hasRole } from "@/lib/auth/types";
import { AdminHazardsShell } from "@/components/admin/AdminHazardsShell";
import { AccessDenied } from "@/components/AccessDenied";
import { NotConfigured } from "@/components/NotConfigured";
import { getReviewDetails } from "@/lib/reviewDetails";

export const dynamic = "force-dynamic";

export default async function AdminHazardsPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/admin/hazards");
  // P0-1: health_officer can now review/confirm hazard rows too (previously
  // admin-only) -- the manual-entry form below stays admin-only in the UI,
  // matching hazard_states_admin_write, which is still the only INSERT
  // policy for this table.
  if (!hasRole(user, ["admin", "health_officer"])) return <AccessDenied />;

  // Session-scoped client: RLS lets only admins and health officers read rows
  // that are waiting for review.
  const supabase = await createClient();

  const [{ data: woredas }, { data: hazardStates, error: hazardError }, { count: reviewQueuePendingCount }] =
    await Promise.all([
      supabase.from("regions").select("id, name_so, name_en").eq("level", "woreda"),
      supabase
        .from("latest_hazard_states")
        .select(
          "id, region_id, hazard, level, confidence, reasoning, source, valid_from, needs_review, review_decision, review_flag",
        )
        .order("valid_from", { ascending: false }),
      // review_queue_admin_only means this returns 0 for a health_officer
      // (RLS-filtered, not an error) -- fine, the badge/link next to it are
      // admin-only anyway.
      supabase.from("review_queue").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ]);

  if (hazardError) console.error("admin hazard states: query failed", hazardError.code, hazardError.message);

  const reviewDetails = await getReviewDetails(
    supabase,
    (hazardStates ?? []).filter((row) => row.needs_review && !row.review_decision).map((row) => row.id),
  );

  return (
    <AdminHazardsShell
      woredas={woredas ?? []}
      hazardStates={hazardStates ?? []}
      loadFailed={hazardError !== null}
      reviewDetails={reviewDetails}
      user={user}
      reviewQueuePendingCount={reviewQueuePendingCount ?? 0}
    />
  );
}

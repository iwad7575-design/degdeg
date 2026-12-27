import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { hasRole } from "@/lib/auth/types";
import { ReviewQueueShell } from "@/components/admin/ReviewQueueShell";
import { AccessDenied } from "@/components/AccessDenied";
import { NotConfigured } from "@/components/NotConfigured";

export const dynamic = "force-dynamic";

/** The table keeps every decided item. Listing them all would pass the API's 1,000-row limit and push pending ones out. */
const DECIDED_LIMIT = 200;
const COLUMNS = "id, stage, region_id, reason, payload, status, resolved_by, resolved_at, resolution_reason, created_at";

export default async function AdminReviewQueuePage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/admin/review-queue");
  // review_queue_admin_only is genuinely admin-only (unlike hazard_states,
  // which P0-1 widened to admin+health_officer) -- no other role can even
  // read this table, so the page gate matches exactly.
  if (!hasRole(user, ["admin"])) return <AccessDenied />;

  const supabase = await createClient();

  const [{ data: pending }, { data: decided }, { data: regions }] = await Promise.all([
    supabase
      .from("review_queue")
      .select(COLUMNS)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    supabase
      .from("review_queue")
      .select(COLUMNS)
      .neq("status", "pending")
      .order("resolved_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(DECIDED_LIMIT),
    supabase.from("regions").select("id, name_so, name_en"),
  ]);

  return (
    <ReviewQueueShell
      rows={[...(pending ?? []), ...(decided ?? [])]}
      regions={regions ?? []}
      decidedLimit={DECIDED_LIMIT}
      user={user}
    />
  );
}

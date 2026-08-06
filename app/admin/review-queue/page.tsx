import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { hasRole } from "@/lib/auth/types";
import { ReviewQueueShell } from "@/components/admin/ReviewQueueShell";
import { AccessDenied } from "@/components/AccessDenied";
import { NotConfigured } from "@/components/NotConfigured";

export const dynamic = "force-dynamic";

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

  const [{ data: rows }, { data: regions }] = await Promise.all([
    supabase
      .from("review_queue")
      .select("id, stage, region_id, reason, payload, status, resolved_by, resolved_at, created_at")
      .order("created_at", { ascending: false }),
    supabase.from("regions").select("id, name_so, name_en"),
  ]);

  return <ReviewQueueShell rows={rows ?? []} regions={regions ?? []} user={user} />;
}

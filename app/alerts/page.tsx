import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { hasRole } from "@/lib/auth/types";
import { AlertsShell } from "@/components/alerts/AlertsShell";
import { AccessDenied } from "@/components/AccessDenied";
import { NotConfigured } from "@/components/NotConfigured";

export const dynamic = "force-dynamic";

export default async function AlertsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; level?: string; region?: string; date?: string }>;
}) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/alerts");
  // alerts_health_officer_read / alerts_admin_all (RLS) are the only two
  // SELECT policies on alerts -- viewer/drm would see zero rows even if
  // this gate were wider, so match it exactly rather than show an
  // always-empty page for those roles.
  if (!hasRole(user, ["admin", "health_officer"])) return <AccessDenied />;

  const { status, level, region, date } = await searchParams;

  const supabase = await createClient();

  let query = supabase
    .from("alerts_with_status")
    .select(
      "id, region_id, disease, hazard, level, window_start, window_end, status, status_at, created_at",
    );

  if (status) query = query.eq("status", status);
  if (level) query = query.eq("level", level);
  if (region) query = query.eq("region_id", region);
  if (date) {
    const start = new Date(`${date}T00:00:00.000Z`);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    query = query.gte("created_at", start.toISOString()).lt("created_at", end.toISOString());
  }

  const [{ data: alerts }, { data: woredas }] = await Promise.all([
    query.order("created_at", { ascending: false }),
    supabase.from("regions").select("id, name_so, name_en").eq("level", "woreda"),
  ]);

  return (
    <AlertsShell
      alerts={alerts ?? []}
      woredas={woredas ?? []}
      user={user}
      filters={{ status, level, region, date }}
    />
  );
}

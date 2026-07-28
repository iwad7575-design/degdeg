import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { AdminHazardsShell } from "@/components/admin/AdminHazardsShell";
import { AccessDenied } from "@/components/AccessDenied";
import { NotConfigured } from "@/components/NotConfigured";

export const dynamic = "force-dynamic";

export default async function AdminHazardsPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/admin/hazards");
  if (user.role !== "admin") return <AccessDenied />;

  // Session-scoped client: any authenticated user already reads all
  // hazard_states rows (including needs_review) per the MS2 policy, so this
  // works identically to the old admin-client read, minus the reliance on
  // the service-role key for a page that's now properly gated anyway.
  const supabase = await createClient();

  const [{ data: woredas }, { data: hazardStates }] = await Promise.all([
    supabase.from("regions").select("id, name_so, name_en").eq("level", "woreda"),
    supabase
      .from("latest_hazard_states")
      .select("region_id, hazard, level, source, valid_from, needs_review")
      .order("valid_from", { ascending: false }),
  ]);

  return (
    <AdminHazardsShell
      woredas={woredas ?? []}
      hazardStates={hazardStates ?? []}
      user={user}
    />
  );
}

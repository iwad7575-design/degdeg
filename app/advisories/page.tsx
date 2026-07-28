import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, hasRole } from "@/lib/auth/session";
import { AdvisoriesShell } from "@/components/advisories/AdvisoriesShell";
import { AccessDenied } from "@/components/AccessDenied";
import { NotConfigured } from "@/components/NotConfigured";

export const dynamic = "force-dynamic";

export default async function AdvisoriesPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/advisories");
  if (!hasRole(user, ["health_officer", "admin"])) return <AccessDenied />;

  const supabase = await createClient();
  const { data: woredas } = await supabase
    .from("regions")
    .select("id, name_so, name_en")
    .eq("level", "woreda");

  return <AdvisoriesShell woredas={woredas ?? []} user={user} />;
}

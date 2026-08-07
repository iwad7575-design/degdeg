import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { hasRole } from "@/lib/auth/types";
import { OutcomesShell } from "@/components/admin/OutcomesShell";
import { AccessDenied } from "@/components/AccessDenied";
import { NotConfigured } from "@/components/NotConfigured";

export const dynamic = "force-dynamic";

export default async function AdminOutcomesPage({
  searchParams,
}: {
  searchParams: Promise<{ region?: string; disease?: string; date?: string }>;
}) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/admin/outcomes");
  // health_outcomes_admin_all / health_outcomes_health_officer_read (RLS)
  // are the only two SELECT policies -- viewer/drm get zero rows even if
  // this gate were wider, matching the /alerts precedent.
  if (!hasRole(user, ["admin", "health_officer"])) return <AccessDenied />;

  const { region, disease, date } = await searchParams;

  const supabase = await createClient();

  let query = supabase
    .from("health_outcomes")
    .select(
      "id, region_id, disease, period_start, period_end, case_count, admission_count, death_count, confirmed, confirmation_basis, data_source, source_reference, reported_at, entered_at, notes",
    );

  if (region) query = query.eq("region_id", region);
  if (disease) query = query.ilike("disease", `%${disease}%`);
  if (date) query = query.lte("period_start", date).gte("period_end", date);

  const [{ data: outcomes }, { data: allWoredas }] = await Promise.all([
    query.order("period_start", { ascending: false }),
    supabase.from("regions").select("id, name_so, name_en").eq("level", "woreda"),
  ]);

  // health_officer only ever enters/sees their own region -- narrow the
  // form's region dropdown to match, rather than showing 100 woredas RLS
  // would reject 99 of on submit.
  const woredas =
    user.role === "health_officer"
      ? (allWoredas ?? []).filter((w) => w.id === user.regionId)
      : (allWoredas ?? []);

  return (
    <OutcomesShell
      outcomes={outcomes ?? []}
      woredas={woredas}
      user={user}
      filters={{ region, disease, date }}
    />
  );
}

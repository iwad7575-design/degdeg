import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { hasRole } from "@/lib/auth/types";
import { RecommendedActionsShell } from "@/components/admin/RecommendedActionsShell";
import { AccessDenied } from "@/components/AccessDenied";
import { NotConfigured } from "@/components/NotConfigured";

export const dynamic = "force-dynamic";

export default async function AdminActionsPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/admin/actions");
  // recommended_actions_admin_write mirrors impact_rules_admin_write --
  // this is knowledge-base curation, the same admin-only tier as the rules
  // table itself, not a health_officer review workflow like /admin/hazards.
  if (!hasRole(user, ["admin"])) return <AccessDenied />;

  const supabase = await createClient();

  const [{ data: rules }, { data: actions }] = await Promise.all([
    supabase.from("impact_rules").select("code, hazard, disease, evidence_ref").order("code"),
    supabase
      .from("recommended_actions")
      .select(
        "id, rule_code, action_text, responsible_actor, timeframe, min_level, source_ref, provenance, sort_order",
      )
      .order("rule_code")
      .order("sort_order"),
  ]);

  return <RecommendedActionsShell rules={rules ?? []} actions={actions ?? []} user={user} />;
}

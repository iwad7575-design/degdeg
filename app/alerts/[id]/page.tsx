import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { hasRole } from "@/lib/auth/types";
import { isActionApplicableAtLevel, type HazardLevel } from "@/lib/hazard-levels";
import { AlertDetailShell } from "@/components/alerts/AlertDetailShell";
import { AccessDenied } from "@/components/AccessDenied";
import { NotConfigured } from "@/components/NotConfigured";

export const dynamic = "force-dynamic";

export default async function AlertDetailPage({ params }: { params: Promise<{ id: string }> }) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/alerts");
  if (!hasRole(user, ["admin", "health_officer"])) return <AccessDenied />;

  const { id } = await params;
  const supabase = await createClient();

  const { data: alert } = await supabase.from("alerts_with_status").select("*").eq("id", id).maybeSingle();
  if (!alert) notFound();

  const [{ data: region }, { data: healthRisk }, { data: hazardState }, { data: events }] = await Promise.all([
    supabase.from("regions").select("id, name_so, name_en").eq("id", alert.region_id).maybeSingle(),
    alert.health_risk_id
      ? supabase
          .from("health_risks")
          .select("id, disease, risk_level, rationale, cited_rule_codes")
          .eq("id", alert.health_risk_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    alert.hazard_state_id
      ? supabase
          .from("hazard_states")
          .select("id, confidence, reasoning")
          .eq("id", alert.hazard_state_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("alert_events")
      .select("id, event_type, actor, comment, recommended_action_id, created_at, users(role, org)")
      .eq("alert_id", id)
      .order("created_at", { ascending: true }),
  ]);

  let recommendedActions: {
    id: string;
    rule_code: string;
    action_text: string;
    responsible_actor: string | null;
    timeframe: string | null;
    min_level: HazardLevel | null;
  }[] = [];

  if (healthRisk?.cited_rule_codes?.length) {
    const { data: candidateActions } = await supabase
      .from("recommended_actions")
      .select("id, rule_code, action_text, responsible_actor, timeframe, min_level")
      .in("rule_code", healthRisk.cited_rule_codes);

    recommendedActions = (candidateActions ?? []).filter((action) =>
      isActionApplicableAtLevel(action.min_level, healthRisk.risk_level as HazardLevel),
    );
  }

  return (
    <AlertDetailShell
      alert={alert}
      region={region}
      healthRisk={healthRisk}
      hazardState={hazardState}
      events={events ?? []}
      recommendedActions={recommendedActions}
      user={user}
    />
  );
}

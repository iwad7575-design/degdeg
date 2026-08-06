import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { hasRole } from "@/lib/auth/types";
import { AiLogDetail } from "@/components/admin/AiLogDetail";
import { AccessDenied } from "@/components/AccessDenied";
import { NotConfigured } from "@/components/NotConfigured";

export const dynamic = "force-dynamic";

export default async function AdminAiLogDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/admin/ai-logs");
  if (!hasRole(user, ["admin"])) return <AccessDenied />;

  const { id } = await params;
  const supabase = await createClient();

  const { data: row } = await supabase
    .from("ai_logs")
    .select("id, stage, region_id, model, prompt, raw_response, validation_result, error, created_at")
    .eq("id", id)
    .maybeSingle();

  if (!row) notFound();

  const { data: region } = row.region_id
    ? await supabase.from("regions").select("id, name_so, name_en").eq("id", row.region_id).maybeSingle()
    : { data: null };

  return <AiLogDetail row={row} region={region} user={user} />;
}

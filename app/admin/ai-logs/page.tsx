import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { hasRole } from "@/lib/auth/types";
import { AiLogsShell } from "@/components/admin/AiLogsShell";
import { AccessDenied } from "@/components/AccessDenied";
import { NotConfigured } from "@/components/NotConfigured";
import type { AIStage } from "@/lib/ai/log";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

export default async function AdminAiLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string; region?: string; result?: string; date?: string; page?: string }>;
}) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/admin/ai-logs");
  // ai_logs_admin_only is genuinely admin-only -- raw prompts/responses are
  // internal, unlike hazard_states which health_officer can also review.
  if (!hasRole(user, ["admin"])) return <AccessDenied />;

  const params = await searchParams;
  const { stage, region, result, date } = params;
  const page = Math.max(1, Number(params.page) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const supabase = await createClient();

  let query = supabase
    .from("ai_logs")
    .select("id, stage, region_id, model, validation_result, error, created_at", { count: "exact" });

  if (stage) query = query.eq("stage", stage as AIStage);
  if (region) query = query.eq("region_id", region);
  if (result) query = query.eq("validation_result", result);
  if (date) {
    const start = new Date(`${date}T00:00:00.000Z`);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    query = query.gte("created_at", start.toISOString()).lt("created_at", end.toISOString());
  }

  const [{ data: rows, count }, { data: woredas }] = await Promise.all([
    query.order("created_at", { ascending: false }).range(from, to),
    supabase.from("regions").select("id, name_so, name_en").eq("level", "woreda"),
  ]);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  return (
    <AiLogsShell
      rows={rows ?? []}
      woredas={woredas ?? []}
      user={user}
      page={page}
      totalPages={totalPages}
      filters={{ stage, region, result, date }}
    />
  );
}

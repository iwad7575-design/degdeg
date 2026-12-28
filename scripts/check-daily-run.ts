/**
 * Fails when the daily run left too many districts without an update, so that
 * GitHub sends its email, as it does for the data workflows.
 *
 * The log of this public repo is public: print causes and counts, never the
 * provider's own message.
 *
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
 */
import { createClient } from "@supabase/supabase-js";
import { dailyRun, latestRunDay, type RunRow } from "../lib/dailyRun";

/** Stricter than the dashboard notice: credits usually run out partway through one run and stop the next one completely. */
const MIN_UPDATED_SHARE = 0.8;

async function main() {
  const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  const now = new Date();
  const day = latestRunDay(now);

  const [districts, runs, failures] = await Promise.all([
    supabase.from("regions").select("id", { count: "exact", head: true }).eq("level", "woreda").eq("rules_status", "operational"),
    supabase.from("ingestion_runs").select("zone, started_at, succeeded_count").gte("started_at", day),
    supabase.from("ai_logs").select("error").eq("stage", "interpret").eq("validation_result", "escalated").gte("created_at", day),
  ]);
  const failed = districts.error ?? runs.error ?? failures.error;
  if (failed) throw new Error(`Could not read the run: ${failed.message}`);
  if (!districts.count) throw new Error("No districts found");

  const run = dailyRun((runs.data ?? []) as RunRow[], now);
  const summary = `Daily run of ${day}: ${run.updated} of ${districts.count} districts updated.`;
  if (run.updated >= districts.count * MIN_UPDATED_SHARE) {
    console.log(summary);
    return;
  }

  const causes = new Map<string, number>();
  for (const { error } of failures.data ?? []) {
    const cause = (error as string | null)?.split(":")[0] ?? "unknown";
    causes.set(cause, (causes.get(cause) ?? 0) + 1);
  }
  const causeText = [...causes].sort((a, b) => b[1] - a[1]).map(([cause, n]) => `${cause} (${n})`).join(", ");
  console.log(`::error::${summary} ${causeText ? `AI failures: ${causeText}.` : "No AI failure was logged: check the Vercel logs."}`);
  process.exitCode = 1;
}

main().catch((err) => {
  console.log(`::error::${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});

/**
 * RETIRED. This un-hides warnings under the August 2026 rule, which held only
 * low-confidence ones. Every warning now waits for review, so running it again
 * would publish assessments nobody has checked. It stops before doing anything
 * and is kept as a record of the August change.
 *
 * P0-1 backfill: re-evaluates every hazard_states row's needs_review flag
 * under the new gating policy (computeHazardNeedsReview in
 * lib/hazard-levels.ts, duplicated below to keep this script free of any
 * server-only import chain) -- rows written under the old formula
 * (confidence='low' OR level='emergency') can be needlessly hidden under
 * the new one (level in warning/emergency AND confidence='low'). The old
 * formula's "true" set is a superset of the new one's, so this only ever
 * un-hides rows, never hides an already-published one.
 *
 * Cascades the same un-hide to derived health_risks rows that were only
 * needs_review=true because of their parent hazard -- not because of their
 * own risk_level='emergency', which is left untouched (same asymmetry as
 * the admin confirm action in app/admin/hazards/actions.ts).
 *
 * This is a policy-driven reclassification, not a human decision: flipped
 * rows do NOT get review_decision/confirmed_by/confirmed_at set -- those
 * fields are reserved for an actual person's confirm/reject action via
 * /admin/hazards. Rows a human has already decided on (review_decision
 * is not null) are never touched here, in either table.
 *
 * Run: npx tsx --env-file=.env.local scripts/backfill-needs-review.ts
 */
import { createClient } from "@supabase/supabase-js";

type HazardLevel = "low" | "watch" | "warning" | "emergency";
type Confidence = "low" | "medium" | "high" | null;

function computeHazardNeedsReview(level: HazardLevel, confidence: Confidence): boolean {
  return (level === "warning" || level === "emergency") && confidence === "low";
}

async function main() {
  if (!process.argv.includes("--publish-unreviewed-warnings")) {
    throw new Error("Retired: this would publish unreviewed warnings. See the note at the top of the file.");
  }
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  const { data: rows, error } = await supabase
    .from("hazard_states")
    .select("id, hazard, level, confidence, needs_review, review_decision");
  if (error) throw error;

  console.log(`Total hazard_states rows: ${rows?.length ?? 0}`);

  const beforeByHazard = new Map<string, { total: number; hidden: number }>();
  for (const row of rows ?? []) {
    const bucket = beforeByHazard.get(row.hazard) ?? { total: 0, hidden: 0 };
    bucket.total += 1;
    if (row.needs_review) bucket.hidden += 1;
    beforeByHazard.set(row.hazard, bucket);
  }
  console.log("Before -- total/hidden by hazard:", Object.fromEntries(beforeByHazard));

  const toFlip = (rows ?? []).filter((row) => {
    if (row.review_decision) return false; // a human already decided -- never override
    const correct = computeHazardNeedsReview(row.level, row.confidence);
    return correct !== row.needs_review;
  });
  console.log(`Rows needing a needs_review flip: ${toFlip.length}`);

  let updated = 0;
  for (const row of toFlip) {
    const newValue = computeHazardNeedsReview(row.level, row.confidence);
    const { error: updateError } = await supabase
      .from("hazard_states")
      .update({ needs_review: newValue })
      .eq("id", row.id);
    if (updateError) {
      console.error(`Failed to update hazard_states ${row.id}: ${updateError.message}`);
      continue;
    }
    updated++;

    if (newValue === false) {
      const { error: cascadeError } = await supabase
        .from("health_risks")
        .update({ needs_review: false })
        .eq("derived_from_hazard_id", row.id)
        .is("review_decision", null)
        .neq("risk_level", "emergency");
      if (cascadeError) {
        console.error(`Failed to cascade to health_risks for hazard ${row.id}: ${cascadeError.message}`);
      }
    }
  }

  console.log(`\nUpdated ${updated} hazard_states rows.`);

  const { data: afterRows, error: afterError } = await supabase
    .from("hazard_states")
    .select("hazard, needs_review");
  if (afterError) throw afterError;

  const afterByHazard = new Map<string, { total: number; hidden: number }>();
  for (const row of afterRows ?? []) {
    const bucket = afterByHazard.get(row.hazard) ?? { total: 0, hidden: 0 };
    bucket.total += 1;
    if (row.needs_review) bucket.hidden += 1;
    afterByHazard.set(row.hazard, bucket);
  }
  console.log("After -- total/hidden by hazard:", Object.fromEntries(afterByHazard));
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });

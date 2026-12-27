/**
 * One-off: re-runs AI Stage 2 (anticipate) for a small sample of woredas
 * against their current hazard_states, using the corrected validator
 * (lib/ai/validators.ts -- outcome-category matching), and replaces their
 * existing health_risks with the freshly-grounded set. Written to verify
 * the citation-accuracy fix against real production data (MS8 follow-up).
 *
 * Usage:
 *   npm run reanticipate:sample -- Filtu "Godey town" Shabelle
 */
import { createAdminClient } from "../lib/supabase/admin";
import { anticipateHealthRisks } from "../lib/ai/anticipate";
import type { ImpactRuleRow } from "../lib/ai/validators";
import type { HazardAssessment } from "../lib/ai/schemas";

async function main() {
  const woredaNames = process.argv.slice(2);
  if (woredaNames.length === 0) {
    throw new Error('Usage: npm run reanticipate:sample -- "Woreda One" "Woreda Two"');
  }

  const supabase = createAdminClient();

  const { data: rules, error: rulesError } = await supabase
    .from("impact_rules")
    .select("code, hazard, lead_time_weeks, disease, condition");
  if (rulesError || !rules) throw new Error(`Failed to load impact_rules: ${rulesError?.message}`);

  for (const name of woredaNames) {
    const { data: region, error: regionError } = await supabase
      .from("regions")
      .select("id, name_en")
      .eq("level", "woreda")
      .eq("name_en", name)
      .single();
    if (regionError || !region) {
      console.warn(`! Woreda "${name}" not found, skipping.`);
      continue;
    }

    const { data: hazardState, error: hazardError } = await supabase
      .from("latest_hazard_states")
      .select("id, hazard, level, confidence, reasoning")
      .eq("region_id", region.id)
      .order("valid_from", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (hazardError || !hazardState) {
      console.warn(`! No current hazard_states row for "${name}", skipping.`);
      continue;
    }

    const assessment: HazardAssessment = {
      hazard: hazardState.hazard,
      level: hazardState.level,
      confidence: hazardState.confidence,
      reasoning: hazardState.reasoning ?? "",
      // dataSources isn't persisted on hazard_states (it's a live-response
      // field, see interpret.ts) -- every row predating the ICPAC source
      // was open-meteo-only, and anticipate.ts doesn't read this field
      // anyway, so backfilling it here is safe.
      dataSources: ["open-meteo"],
    };

    const { data: cdi, error: cdiError } = await supabase
      .from("icpac_cdi_readings")
      .select("dekad_start, dekad_end, cdi_class")
      .eq("region_id", region.id)
      .order("dekad_start", { ascending: false })
      .limit(12);
    if (cdiError) throw new Error(`Failed to load CDI readings for ${name}: ${cdiError.message}`);

    console.log(`\n=== ${name} (${assessment.hazard}/${assessment.level}) ===`);
    const result = await anticipateHealthRisks({
      regionId: region.id,
      regionName: name,
      hazardAssessment: assessment,
      rules: rules as ImpactRuleRow[],
      cdiDekads: (cdi ?? []).map((r) => ({ dekadStart: r.dekad_start, dekadEnd: r.dekad_end, cdiClass: r.cdi_class })),
    });

    if (result.accepted.length === 0) {
      console.log(`  (no health risks accepted -- ${result.escalatedCount} escalated to review_queue)`);
      continue;
    }

    // Replace this woreda's existing health_risks tied to its current
    // hazard_state with the freshly re-anticipated, correctly-cited set.
    const { error: deleteError } = await supabase
      .from("health_risks")
      .delete()
      .eq("derived_from_hazard_id", hazardState.id);
    if (deleteError) throw new Error(`Failed to clear old health_risks for ${name}: ${deleteError.message}`);

    const rowsToInsert = result.accepted.map((risk) => {
      const base = new Date();
      const windowStart = new Date(base.getTime() + risk.window_start_weeks * 7 * 24 * 60 * 60 * 1000);
      const windowEnd = new Date(base.getTime() + risk.window_end_weeks * 7 * 24 * 60 * 60 * 1000);
      return {
        region_id: region.id,
        disease: risk.disease,
        risk_level: risk.risk_level,
        window_start: windowStart.toISOString().slice(0, 10),
        window_end: windowEnd.toISOString().slice(0, 10),
        derived_from_hazard_id: hazardState.id,
        rationale: risk.rationale,
        cited_rule_codes: risk.cited_rule_codes,
        rule_conditions: risk.rule_conditions,
        needs_review: risk.risk_level === "emergency",
      };
    });

    const { error: insertError } = await supabase.from("health_risks").insert(rowsToInsert);
    if (insertError) throw new Error(`Failed to insert corrected health_risks for ${name}: ${insertError.message}`);

    for (const risk of result.accepted) {
      console.log(`  - ${risk.disease}  [${risk.cited_rule_codes.join(", ")}]  weeks ${risk.window_start_weeks}-${risk.window_end_weeks}`);
    }
    if (result.escalatedCount > 0) {
      console.log(`  (${result.escalatedCount} additional row(s) escalated to review_queue)`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

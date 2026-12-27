"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { AI_MODEL } from "@/lib/ai/client";
import { isActionApplicableAtLevel } from "@/lib/hazard-levels";
import { countHeldWarnings } from "@/lib/heldAssessments";
import {
  generateAdvisory,
  type AdvisoryActionFact,
  type AdvisoryFormat,
  type AdvisoryHazardFact,
  type AdvisoryHealthRiskFact,
  type AdvisoryLang,
} from "@/lib/ai/advisory";

export type AdvisoryRow = {
  id: string;
  region_id: string;
  lang: AdvisoryLang;
  audience: AdvisoryFormat;
  content: string;
  generated_by: string;
  approved_by: string | null;
  approved_by_name: string | null;
  published_at: string | null;
  created_at: string;
};

export type GenerateResult =
  | { status: "ok"; rows: AdvisoryRow[] }
  | { status: "no_data" }
  | { status: "escalated" }
  | { status: "rules_pending_codesign" }
  | { status: "error"; message: string };

const FORMATS: AdvisoryFormat[] = ["whatsapp", "radio", "memo"];
const LANGS: AdvisoryLang[] = ["so", "en"];

/**
 * Generates a fresh 6-row batch (3 formats x 2 languages) for a woreda from
 * its CURRENT confirmed (needs_review = false) hazard_states/health_risks
 * only — never from unconfirmed AI output (rule 3).
 *
 * Session-scoped client: the advisories_admin_write RLS policy (MS2) is
 * what actually restricts the INSERT to admins — a health_officer calling
 * this gets a clean RLS-violation error back, surfaced as status "error".
 * The UI hides the Generate button for non-admins so this path is a
 * backstop, not the primary gate.
 */
export async function generateAdvisoryForRegion(
  regionId: string,
  regionNameEn: string,
): Promise<GenerateResult> {
  const supabase = await createClient();

  // Server-side enforcement (not just a hidden button) of the multi-country
  // demo layer's constraint: a region pending national co-design must never
  // get an advisory generated for it, even by a human clicking "Generate"
  // against stale confirmed rows from before it was marked pending. See
  // regions.rules_status.
  const { data: region, error: regionError } = await supabase
    .from("regions")
    .select("rules_status")
    .eq("id", regionId)
    .single();
  if (regionError) return { status: "error", message: regionError.message };
  if (region?.rules_status === "pending_codesign") {
    return { status: "rules_pending_codesign" };
  }

  const [hazardRes, riskRes, heldWarnings] = await Promise.all([
    supabase
      .from("latest_hazard_states")
      .select("hazard, level, confidence, reasoning, valid_from, valid_to")
      .eq("region_id", regionId)
      .eq("needs_review", false),
    supabase
      .from("latest_health_risks")
      .select("disease, risk_level, window_start, window_end, rationale, cited_rule_codes")
      .eq("region_id", regionId)
      .eq("needs_review", false),
    countHeldWarnings([regionId]),
  ]);

  if (hazardRes.error) return { status: "error", message: hazardRes.error.message };
  if (riskRes.error) return { status: "error", message: riskRes.error.message };
  if (heldWarnings === null) {
    return { status: "error", message: "Could not check for warnings awaiting review, so nothing was generated. Try again." };
  }

  const risksWithCodes = (riskRes.data ?? []) as (AdvisoryHealthRiskFact & {
    cited_rule_codes: string[];
  })[];

  const hazardFacts = (hazardRes.data ?? []) as AdvisoryHazardFact[];
  const healthRiskFacts: AdvisoryHealthRiskFact[] = risksWithCodes.map(
    ({ cited_rule_codes: _cited_rule_codes, ...fact }) => fact,
  );

  if (hazardFacts.length === 0 && healthRiskFacts.length === 0) {
    return { status: "no_data" };
  }

  // Section C: only the actions actually applicable to THIS woreda's
  // current risks -- level-gated per risk (a rule cited by both a "watch"
  // and a "warning" risk fact could unlock different action subsets) and
  // deduped, since the same action can be unlocked by more than one risk.
  const allCitedCodes = Array.from(new Set(risksWithCodes.flatMap((r) => r.cited_rule_codes)));
  let actionFacts: AdvisoryActionFact[] = [];
  if (allCitedCodes.length > 0) {
    const { data: candidateActions, error: actionsError } = await supabase
      .from("recommended_actions")
      .select("id, rule_code, action_text, responsible_actor, timeframe, min_level")
      .in("rule_code", allCitedCodes);

    if (actionsError) return { status: "error", message: actionsError.message };

    const applicableActionIds = new Set<string>();
    for (const risk of risksWithCodes) {
      for (const action of candidateActions ?? []) {
        if (
          risk.cited_rule_codes.includes(action.rule_code) &&
          isActionApplicableAtLevel(action.min_level, risk.risk_level)
        ) {
          applicableActionIds.add(action.id);
        }
      }
    }

    actionFacts = (candidateActions ?? [])
      .filter((action) => applicableActionIds.has(action.id))
      .map(({ rule_code, action_text, responsible_actor, timeframe }) => ({
        rule_code,
        action_text,
        responsible_actor,
        timeframe,
      }));
  }

  const result = await generateAdvisory({
    regionId,
    regionName: regionNameEn,
    hazardFacts,
    healthRiskFacts,
    actionFacts,
    heldWarnings,
  });

  if (result.status === "escalated") {
    return { status: "escalated" };
  }

  const rowsToInsert = FORMATS.flatMap((audience) =>
    LANGS.map((lang) => ({
      region_id: regionId,
      lang,
      audience,
      content: result.content[audience][lang],
      generated_by: AI_MODEL,
    })),
  );

  const { data: inserted, error: insertError } = await supabase
    .from("advisories")
    .insert(rowsToInsert)
    .select("*");

  if (insertError || !inserted) {
    return { status: "error", message: insertError?.message ?? "Insert failed" };
  }

  revalidatePath("/advisories");

  return { status: "ok", rows: inserted as AdvisoryRow[] };
}

/** Most recent generation batch for a region (fixed batch size of 6 makes this reliable). */
export async function getLatestAdvisoryBatch(regionId: string): Promise<AdvisoryRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("advisories")
    .select("*")
    .eq("region_id", regionId)
    .order("created_at", { ascending: false })
    .limit(6);

  return (data ?? []) as AdvisoryRow[];
}

export type ApproveResult = { status: "ok" } | { status: "error"; message: string };

/**
 * Approves an entire generation batch at once (all 3 formats x 2 languages
 * from one situational assessment) — publishing only the WhatsApp/English
 * variant while the Somali/memo variants stayed draft would be confusing.
 *
 * Session-scoped client: the advisories_health_officer_approve RLS policy
 * (MS2) restricts a health_officer's UPDATE to rows in their own region;
 * admin's advisories_admin_write policy is unrestricted. Both are enforced
 * by Postgres, not application code.
 *
 * approved_by is now the real signed-in user's id (MS7 closes the gap
 * flagged in the MS6 notes). approved_by_name stays as a human-readable
 * display fallback for advisories approved before auth existed.
 */
export async function approveAdvisoryBatch(
  regionId: string,
  createdAt: string,
  approverName: string,
): Promise<ApproveResult> {
  const trimmedName = approverName.trim();
  if (!trimmedName) {
    return { status: "error", message: "Approver name is required." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Not signed in." };
  }

  const { error } = await supabase
    .from("advisories")
    .update({
      approved_by: user.id,
      approved_by_name: trimmedName,
      published_at: new Date().toISOString(),
    })
    .eq("region_id", regionId)
    .eq("created_at", createdAt)
    .is("published_at", null);

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/advisories");

  return { status: "ok" };
}

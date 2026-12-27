import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { HazardLevel } from "@/lib/hazard-levels";
import type { ConditionStatuses } from "@/lib/ai/ruleTriggers";

export type ReviewSource = {
  sourceId: string;
  attribution: string;
  periodStart: string;
  periodEnd: string;
  fetchedAt: string;
  value?: number | string | Record<string, number | string> | null;
};

export type ReviewRisk = {
  id: string;
  derived_from_hazard_id: string;
  disease: string;
  risk_level: HazardLevel;
  window_start: string;
  window_end: string;
  rationale: string;
  cited_rule_codes: string[];
  /** Null for risks made before 27 December 2026, when rule conditions weren't checked. */
  rule_conditions: Record<string, ConditionStatuses> | null;
};

export type ReviewRule = { code: string; pathway: string; evidence_ref: string };
export type ReviewAction = {
  id: string;
  rule_code: string;
  action_text: string;
  responsible_actor: string | null;
  timeframe: string | null;
  min_level: HazardLevel | null;
};

export type ReviewDetail = { sources: ReviewSource[]; excludedSources: ReviewSource[]; risks: ReviewRisk[] };
export type ReviewDetails = {
  byHazardId: Record<string, ReviewDetail>;
  rules: ReviewRule[];
  actions: ReviewAction[];
};

/** Keeps the request URL short and each result well under the 1,000-row limit. */
const IDS_PER_QUERY = 50;

/**
 * Everything confirming these assessments would publish. Null if any part could
 * not be read, or an assessment is missing: the page must then not offer to
 * confirm, because the reviewer would be approving something they can't see.
 */
export async function getReviewDetails(supabase: SupabaseClient, hazardIds: string[]): Promise<ReviewDetails | null> {
  if (hazardIds.length === 0) return { byHazardId: {}, rules: [], actions: [] };

  const chunks = Array.from({ length: Math.ceil(hazardIds.length / IDS_PER_QUERY) }, (_, i) =>
    hazardIds.slice(i * IDS_PER_QUERY, (i + 1) * IDS_PER_QUERY),
  );
  const [rules, actions, hazardChunks, riskChunks] = await Promise.all([
    supabase.from("impact_rules").select("code, pathway, evidence_ref"),
    supabase
      .from("recommended_actions")
      .select("id, rule_code, action_text, responsible_actor, timeframe, min_level"),
    Promise.all(
      chunks.map((ids) =>
        supabase
          .from("hazard_states")
          .select("id, sources:raw_data->sources, excludedSources:raw_data->excludedSources")
          .in("id", ids),
      ),
    ),
    Promise.all(
      chunks.map((ids) =>
        supabase
          .from("health_risks")
          .select(
            "id, derived_from_hazard_id, disease, risk_level, window_start, window_end, rationale, cited_rule_codes, rule_conditions",
          )
          .in("derived_from_hazard_id", ids)
          .order("window_start"),
      ),
    ),
  ]);

  const failed = [rules, actions, ...hazardChunks, ...riskChunks].find((result) => result.error);
  if (failed?.error) {
    console.error("review details: query failed", failed.error.code, failed.error.message);
    return null;
  }

  const byHazardId: Record<string, ReviewDetail> = {};
  for (const row of hazardChunks.flatMap((result) => result.data ?? [])) {
    byHazardId[row.id as string] = {
      // Null for an assessment entered by hand.
      sources: (row.sources as ReviewSource[] | null) ?? [],
      excludedSources: (row.excludedSources as ReviewSource[] | null) ?? [],
      risks: [],
    };
  }
  if (hazardIds.some((id) => !byHazardId[id])) {
    console.error("review details: an assessment is missing");
    return null;
  }
  for (const risk of riskChunks.flatMap((result) => (result.data ?? []) as ReviewRisk[])) {
    byHazardId[risk.derived_from_hazard_id].risks.push(risk);
  }
  return {
    byHazardId,
    rules: (rules.data ?? []) as ReviewRule[],
    actions: (actions.data ?? []) as ReviewAction[],
  };
}

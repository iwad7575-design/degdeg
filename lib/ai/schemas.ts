import { z } from "zod";

export const HAZARD_LEVELS = ["low", "watch", "warning", "emergency"] as const;
export const CONFIDENCE_LEVELS = ["low", "medium", "high"] as const;

/**
 * Keep in sync with DataSourceId in lib/data-sources/types.ts -- duplicated
 * here (rather than imported) so lib/ai/schemas.ts doesn't need to know
 * about lib/data-sources/ as a layering concern; interpret.ts is the one
 * place that actually cross-references both.
 */
export const DATA_SOURCE_IDS = ["open-meteo", "icpac-cdi", "chirps-rainfall", "ndvi-eviirs", "glofas-discharge"] as const;

/** AI Stage 1 (interpret) output for a single hazard. */
export const hazardAssessmentSchema = z.object({
  hazard: z.enum(["drought", "flood"]),
  level: z.enum(HAZARD_LEVELS),
  confidence: z.enum(CONFIDENCE_LEVELS),
  reasoning: z.string().min(1),
  dataSources: z.array(z.enum(DATA_SOURCE_IDS)).min(1),
});
export type HazardAssessment = z.infer<typeof hazardAssessmentSchema>;

/**
 * Wire schema for the actual Stage 1 model call: drought and flood are
 * assessed independently, every run, for every woreda -- a woreda that only
 * ever gets a drought assessment (the historical bug this replaced) can
 * never legitimately have a flood row written. `hazard` is omitted from
 * each nested object since the key ("drought"/"flood") already says which
 * one it is; interpret.ts adds it back in when building the two
 * `HazardAssessment` objects the rest of the app (anticipate.ts,
 * hazard_states inserts) already knows how to handle unchanged.
 *
 * `dataSources` is rule 1 (grounding) applied to source citation, not just
 * rule citation: the model must name every input that actually informed
 * this assessment ("open-meteo" always; "icpac-cdi" only when a CDI reading
 * was provided for drought). interpret.ts hard-checks this against what was
 * actually in the prompt -- see floodDataSourcesHonest/droughtCdiCitationHonest.
 */
const singleHazardAssessmentFields = z.object({
  level: z.enum(HAZARD_LEVELS),
  confidence: z.enum(CONFIDENCE_LEVELS),
  reasoning: z.string().min(1),
  dataSources: z.array(z.enum(DATA_SOURCE_IDS)).min(1),
});
export const dualHazardAssessmentSchema = z.object({
  drought: singleHazardAssessmentFields,
  flood: singleHazardAssessmentFields,
});
export type DualHazardAssessment = z.infer<typeof dualHazardAssessmentSchema>;

/**
 * AI Stage 2 (anticipate) output, one row per anticipated health risk.
 * `window_start_weeks`/`window_end_weeks` are relative to hazard onset —
 * the ingest route converts them to absolute dates before insert.
 * Grounding (citation exists + window inside that rule's range) is checked
 * separately in validators.ts, since it depends on the impact_rules table.
 */
export const healthRiskSchema = z
  .object({
    disease: z.string().min(1),
    risk_level: z.enum(HAZARD_LEVELS),
    window_start_weeks: z.number().int().min(0),
    window_end_weeks: z.number().int().min(0),
    cited_rule_codes: z.array(z.string().min(1)).min(1),
    rationale: z.string().min(1),
  })
  .refine((row) => row.window_end_weeks >= row.window_start_weeks, {
    message: "window_end_weeks must be >= window_start_weeks",
    path: ["window_end_weeks"],
  });
export type HealthRiskCandidate = z.infer<typeof healthRiskSchema>;

export const healthRiskArraySchema = z.array(healthRiskSchema);

/**
 * OpenAI's structured-output strict mode requires an object at the schema
 * root — a bare array root is rejected. anticipate.ts sends this wrapper as
 * the response_format and unwraps `.risks` afterward; healthRiskArraySchema
 * above is still the type the rest of the app (validators.ts) works with.
 */
export const healthRiskBatchSchema = z.object({ risks: healthRiskArraySchema });

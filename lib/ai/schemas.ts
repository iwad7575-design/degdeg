import { z } from "zod";

export const HAZARD_LEVELS = ["low", "watch", "warning", "emergency"] as const;
export const CONFIDENCE_LEVELS = ["low", "medium", "high"] as const;

/** AI Stage 1 (interpret) output. */
export const hazardAssessmentSchema = z.object({
  hazard: z.enum(["drought", "flood"]),
  level: z.enum(HAZARD_LEVELS),
  confidence: z.enum(CONFIDENCE_LEVELS),
  reasoning: z.string().min(1),
});
export type HazardAssessment = z.infer<typeof hazardAssessmentSchema>;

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

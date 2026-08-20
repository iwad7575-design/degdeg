import "server-only";
import { createAdminClient } from "../supabase/admin";

export type AIStage = "interpret" | "anticipate" | "advisor" | "advisory" | "outlook";
export type ValidationResult =
  | "valid"
  | "invalid"
  | "retry_valid"
  | "retry_invalid"
  | "escalated"
  | "refused_no_sources"
  | "refused_dosing_question";

export type AILogInput = {
  stage: AIStage;
  regionId: string | null;
  model: string;
  prompt: string;
  rawResponse: string | null;
  validationResult: ValidationResult;
  error?: string;
};

/** Rule 4 (full logging): every AI call, regardless of outcome. */
export async function logAICall(input: AILogInput): Promise<void> {
  const supabase = createAdminClient();
  const { error } = await supabase.from("ai_logs").insert({
    stage: input.stage,
    region_id: input.regionId,
    model: input.model,
    prompt: input.prompt,
    raw_response: input.rawResponse,
    validation_result: input.validationResult,
    error: input.error ?? null,
  });

  if (error) {
    console.error("Failed to write ai_logs row:", error.message);
  }
}

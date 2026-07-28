// Deterministic pre-filter for the clearest individual-patient dosing
// questions (numeric unit patterns are language-agnostic — drug units and
// digits read the same in Somali and English text). This is a backstop,
// not the primary defense: the advisor's system prompt also instructs the
// model to refuse and redirect dosing questions it recognizes from context
// that this regex doesn't catch (rule 5, CLAUDE.md).
const DOSING_PATTERN =
  /\b\d+(\.\d+)?\s*(mg|mcg|ml|iu)\b|\bmg\s*\/\s*kg\b|\bdose\b|\bdosage\b|\bdosing\b|how (many|much) (mg|milligrams?|ml|millilit(er|re)s?|tablets?|pills?)\b|\bwhat dose\b|\bcorrect dose\b/i;

export function isDosingQuestion(message: string): boolean {
  return DOSING_PATTERN.test(message);
}

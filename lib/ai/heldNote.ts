type LangPair = { so: string; en: string };

/**
 * The sentence every outlook and advisory carries when warnings are waiting for
 * review. Code writes it, not the model, so it can't be reworded or left out.
 * Safe to import from client components.
 */
export function heldNote(heldWarnings: number): LangPair | null {
  if (heldWarnings <= 0) return null;
  // TODO(so): translator review -- new strings.
  return heldWarnings === 1
    ? {
        so: "1 digniin sare oo sugaysa dib-u-eegis kuma jirto.",
        en: "1 warning awaiting review is not included.",
      }
    : {
        so: `${heldWarnings} digniin sare oo sugaya dib-u-eegis kuma jiraan.`,
        en: `${heldWarnings} warnings awaiting review are not included.`,
      };
}

/** Adds the sentence to the end of every format, in both languages. */
export function withHeldNote<T extends Record<string, LangPair>>(content: T, heldWarnings: number): T {
  const note = heldNote(heldWarnings);
  if (!note) return content;
  return Object.fromEntries(
    Object.entries(content).map(([format, text]) => [
      format,
      { so: `${text.so.trimEnd()}\n\n${note.so}`, en: `${text.en.trimEnd()}\n\n${note.en}` },
    ]),
  ) as T;
}

/**
 * Without this, a model that sees only published facts may write that all is
 * calm. It is not told about the held warnings: when it was, it wrote its own
 * version of the sentence above.
 */
export function heldPromptRules(heldWarnings: number): string[] {
  if (heldWarnings <= 0) return [];
  return [
    "- OVERRIDES every rule above about empty lists: the facts below cover published assessments only, and they are not complete. Whenever you say that something is absent, zero, unchanged or low, limit it to published assessments, in both languages: write 'no published flood warnings', 'no health risks in the published assessments', 'no actions are listed for the published assessments'. Never write it as a statement about the woreda or the region ('no woredas are at risk', 'all woredas are at low risk', 'no action is needed', 'conditions are calm').",
    "- Do not comment on what is missing or why. A fixed sentence about that is added after your text.",
  ];
}

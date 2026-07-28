export type ChatLanguage = "so" | "en";

// Small, high-confidence function-word lists — not a real language-ID
// model, just enough signal to route to the right response language.
const SOMALI_MARKERS = new Set([
  "waa", "iyo", "maxay", "muxuu", "maxaa", "maxaad", "sidee", "sidaas",
  "goorma", "halkee", "xagee", "miyaa", "waxaan", "waxay", "waxaa", "waxa",
  "adiga", "isaga", "iyada", "annaga", "idinka", "iyaga",
  "caafimaad", "cudur", "cudurada", "daawo", "dawo", "roob", "abaar", "daad",
  "carruur", "canugga", "yaa", "kuwan", "kan", "tan", "leh", "jira", "karo",
  "fadlan", "mahadsanid",
]);

const ENGLISH_MARKERS = new Set([
  "the", "is", "are", "what", "how", "when", "where", "who", "which",
  "does", "do", "did", "and", "for", "with", "health", "disease", "medicine",
  "child", "children", "rain", "drought", "flood", "can", "should", "you",
  "please", "help", "risk", "of", "to", "in", "a", "an", "this", "that",
]);

/**
 * Bilingual routing: Somali vs English, favoring Somali on ties or when no
 * markers match at all (Somali-first per house convention).
 */
export function detectLanguage(message: string): ChatLanguage {
  const words = message
    .toLowerCase()
    .replace(/[^\p{L}\s']/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

  let somaliScore = 0;
  let englishScore = 0;
  for (const word of words) {
    if (SOMALI_MARKERS.has(word)) somaliScore++;
    if (ENGLISH_MARKERS.has(word)) englishScore++;
  }

  return englishScore > somaliScore ? "en" : "so";
}

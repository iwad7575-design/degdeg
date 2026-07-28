export type PageText = { num: number; text: string };
export type DocChunk = { content: string; section: string; chunkIndex: number };

// OpenAI's own rule of thumb: 1 token ≈ ¾ of an English word. Good enough for
// a chunking target — this doesn't need to be an exact tokenizer count.
const WORDS_PER_TOKEN = 0.75;
const CHUNK_TOKENS = 500;
const OVERLAP_TOKENS = 50;
export const CHUNK_WORDS = Math.round(CHUNK_TOKENS * WORDS_PER_TOKEN);
export const OVERLAP_WORDS = Math.round(OVERLAP_TOKENS * WORDS_PER_TOKEN);

type WordToken = { word: string; page: number };

/**
 * Splits page-tracked PDF text into ~500-token chunks with ~50-token
 * overlap, sliding a word-count window across the whole document. Each
 * chunk records the PDF page(s) it was drawn from as a citation label
 * (e.g. "p. 12" or "pp. 12-13").
 */
export function chunkPages(pages: PageText[]): DocChunk[] {
  const words: WordToken[] = [];
  for (const page of pages) {
    for (const word of page.text.split(/\s+/).filter(Boolean)) {
      words.push({ word, page: page.num });
    }
  }

  if (words.length === 0) return [];

  const step = CHUNK_WORDS - OVERLAP_WORDS;
  const chunks: DocChunk[] = [];
  let chunkIndex = 0;

  for (let start = 0; start < words.length; start += step) {
    const slice = words.slice(start, start + CHUNK_WORDS);
    if (slice.length === 0) break;

    const content = slice.map((w) => w.word).join(" ");
    const firstPage = slice[0].page;
    const lastPage = slice[slice.length - 1].page;
    const section = firstPage === lastPage ? `p. ${firstPage}` : `pp. ${firstPage}-${lastPage}`;

    chunks.push({ content, section, chunkIndex: chunkIndex++ });

    // This chunk already reached the end of the document — stop instead of
    // emitting a near-duplicate tiny tail chunk on the next iteration.
    if (start + CHUNK_WORDS >= words.length) break;
  }

  return chunks;
}

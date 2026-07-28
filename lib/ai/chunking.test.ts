import { describe, expect, it } from "vitest";
import { chunkPages, CHUNK_WORDS, OVERLAP_WORDS, type PageText } from "./chunking";

function words(count: number, prefix = "w"): string {
  return Array.from({ length: count }, (_, i) => `${prefix}${i}`).join(" ");
}

describe("chunkPages", () => {
  it("returns no chunks for empty input", () => {
    expect(chunkPages([])).toEqual([]);
  });

  it("returns a single chunk for text shorter than the chunk size", () => {
    const pages: PageText[] = [{ num: 1, text: words(50) }];
    const chunks = chunkPages(pages);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].chunkIndex).toBe(0);
    expect(chunks[0].section).toBe("p. 1");
    expect(chunks[0].content.split(" ")).toHaveLength(50);
  });

  it("labels a chunk that spans two pages as a page range", () => {
    // First page shorter than one chunk, so the single chunk pulls words
    // from both pages.
    const pages: PageText[] = [
      { num: 1, text: words(10, "a") },
      { num: 2, text: words(10, "b") },
    ];
    const chunks = chunkPages(pages);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].section).toBe("pp. 1-2");
  });

  it("produces overlapping consecutive chunks for long text", () => {
    const totalWords = CHUNK_WORDS * 3;
    const pages: PageText[] = [{ num: 1, text: words(totalWords) }];
    const chunks = chunkPages(pages);

    expect(chunks.length).toBeGreaterThan(1);

    const first = chunks[0].content.split(" ");
    const second = chunks[1].content.split(" ");
    // The last OVERLAP_WORDS of chunk 1 should equal the first OVERLAP_WORDS of chunk 2.
    expect(first.slice(-OVERLAP_WORDS)).toEqual(second.slice(0, OVERLAP_WORDS));
  });

  it("does not emit a redundant near-duplicate tail chunk", () => {
    // Exactly one chunk's worth of words -> exactly one chunk, no tiny tail.
    const pages: PageText[] = [{ num: 1, text: words(CHUNK_WORDS) }];
    const chunks = chunkPages(pages);
    expect(chunks).toHaveLength(1);
  });
});

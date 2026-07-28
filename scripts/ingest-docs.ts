/**
 * Ingests protocol PDFs (WHO/Sphere/national CMAM etc.) into the RAG corpus:
 * chunks ~500 tokens with ~50-token overlap, embeds via OpenAI, and stores
 * in documents/doc_chunks with pgvector.
 *
 * Usage:
 *   npm run ingest:docs                       # all PDFs in ./corpus
 *   npm run ingest:docs -- who-cholera.pdf     # just one file
 *
 * Re-running is safe: each file's existing document row (matched by
 * `source = "corpus/<filename>"`) is deleted (cascading to its doc_chunks)
 * and re-inserted fresh, so edits to a PDF are picked up on the next run.
 */

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PDFParse } from "pdf-parse";
import { createAdminClient } from "../lib/supabase/admin";
import { chunkPages } from "../lib/ai/chunking";
import { embedTexts } from "../lib/ai/embeddings";

const CORPUS_DIR = path.join(process.cwd(), "corpus");
const DOC_CHUNK_INSERT_BATCH = 50;

// A handful of PDFs carry unhelpful embedded metadata titles (e.g. leftover
// from a Word -> PDF export) that would otherwise show up verbatim in
// advisor citations. Override by filename, checked before the PDF's own
// metadata -- keeps this fix in place across re-ingestion.
const TITLE_OVERRIDES: Record<string, string> = {
  "communicable-diseases-following-natural-disasters.pdf":
    "WHO: Communicable Diseases Following Natural Disasters",
};

async function listTargetFiles(): Promise<string[]> {
  const requested = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));

  let entries: string[];
  try {
    entries = await readdir(CORPUS_DIR);
  } catch {
    throw new Error(
      `Corpus directory not found: ${CORPUS_DIR}\n` +
        "Create it and put protocol PDFs there (WHO cholera/AWD guidelines, CMAM/IMAM protocol, " +
        "Sphere standards, etc.) before running this script.",
    );
  }

  const pdfFiles = entries.filter((name) => name.toLowerCase().endsWith(".pdf"));

  if (requested.length > 0) {
    const missing = requested.filter((name) => !pdfFiles.includes(name));
    if (missing.length > 0) {
      throw new Error(`Requested file(s) not found in ${CORPUS_DIR}: ${missing.join(", ")}`);
    }
    return requested;
  }

  return pdfFiles;
}

async function ingestFile(filename: string): Promise<{ chunks: number }> {
  const filePath = path.join(CORPUS_DIR, filename);
  const buffer = await readFile(filePath);

  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  let info: Awaited<ReturnType<PDFParse["getInfo"]>>;
  let text: Awaited<ReturnType<PDFParse["getText"]>>;
  try {
    info = await parser.getInfo();
    text = await parser.getText();
  } finally {
    await parser.destroy();
  }

  const title: string =
    TITLE_OVERRIDES[filename] ||
    (typeof info.info?.Title === "string" && info.info.Title.trim()) ||
    filename.replace(/\.pdf$/i, "");
  const source = `corpus/${filename}`;

  const chunks = chunkPages(text.pages);
  if (chunks.length === 0) {
    console.warn(`  ! No extractable text in ${filename} — skipping.`);
    return { chunks: 0 };
  }

  const supabase = createAdminClient();

  // Idempotent re-ingestion: replace any prior version of this file.
  const { error: deleteError } = await supabase.from("documents").delete().eq("source", source);
  if (deleteError) {
    throw new Error(`Failed to clear prior version of ${filename}: ${deleteError.message}`);
  }

  const { data: document, error: insertDocError } = await supabase
    .from("documents")
    .insert({ title, source, lang: "en" })
    .select("id")
    .single();
  if (insertDocError || !document) {
    throw new Error(`Failed to insert document row for ${filename}: ${insertDocError?.message}`);
  }

  const embeddings = await embedTexts(chunks.map((c) => c.content));

  for (let i = 0; i < chunks.length; i += DOC_CHUNK_INSERT_BATCH) {
    const batchChunks = chunks.slice(i, i + DOC_CHUNK_INSERT_BATCH);
    const batchEmbeddings = embeddings.slice(i, i + DOC_CHUNK_INSERT_BATCH);

    const { error: insertChunksError } = await supabase.from("doc_chunks").insert(
      batchChunks.map((chunk, j) => ({
        document_id: document.id,
        chunk_index: chunk.chunkIndex,
        content: chunk.content,
        section: chunk.section,
        embedding: batchEmbeddings[j],
      })),
    );
    if (insertChunksError) {
      throw new Error(`Failed to insert chunks for ${filename}: ${insertChunksError.message}`);
    }
  }

  return { chunks: chunks.length };
}

async function main() {
  const files = await listTargetFiles();

  if (files.length === 0) {
    console.log(`No PDFs found in ${CORPUS_DIR}. Nothing to do.`);
    return;
  }

  console.log(`Ingesting ${files.length} file(s) from ${CORPUS_DIR}...`);

  let totalChunks = 0;
  for (const filename of files) {
    process.stdout.write(`- ${filename}... `);
    try {
      const { chunks } = await ingestFile(filename);
      totalChunks += chunks;
      console.log(`${chunks} chunks`);
    } catch (err) {
      console.log("FAILED");
      console.error(`  ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  console.log(`Done: ${files.length} file(s), ${totalChunks} chunks total.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

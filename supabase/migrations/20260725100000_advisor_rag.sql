-- RAG pipeline (M3/MS5): retrieval support + advisor logging.

-- doc_chunks needs a citation-granularity label ("[doc, section]" in the
-- advisor's inline citations). scripts/ingest-docs.ts sets this to a page
-- label (e.g. "p. 12") derived from the source PDF.
alter table public.doc_chunks add column section text;

comment on column public.doc_chunks.section is 'Citation label shown as [document title, section] — currently a PDF page label set by scripts/ingest-docs.ts.';

-- ai_logs / review_queue: widen `stage` to include the advisor (M3).
alter table public.ai_logs drop constraint ai_logs_stage_check;
alter table public.ai_logs add constraint ai_logs_stage_check
  check (stage in ('interpret', 'anticipate', 'advisor'));

alter table public.review_queue drop constraint review_queue_stage_check;
alter table public.review_queue add constraint review_queue_stage_check
  check (stage in ('interpret', 'anticipate', 'advisor'));

-- ai_logs.validation_result: the advisor's two hard-refusal paths are
-- deterministic short-circuits (no LLM call made), distinct from the
-- retry/escalate vocabulary used by Stage 1/2.
alter table public.ai_logs drop constraint ai_logs_validation_result_check;
alter table public.ai_logs add constraint ai_logs_validation_result_check
  check (
    validation_result in (
      'valid', 'invalid', 'retry_valid', 'retry_invalid', 'escalated',
      'refused_no_sources', 'refused_dosing_question'
    )
  );

-- Cosine-similarity retrieval over doc_chunks. Only ever called server-side
-- via the service-role client (lib/ai/advisor.ts), which already bypasses
-- RLS — no anon/authenticated grants needed. `1 - cosine_distance` is
-- returned directly as `similarity` so callers can apply the threshold gate
-- (rule: below-threshold -> refuse instead of generating) without doing the
-- arithmetic themselves.
create or replace function public.match_doc_chunks(
  query_embedding vector(1536),
  match_count int default 8
)
returns table (
  id uuid,
  document_id uuid,
  document_title text,
  chunk_index int,
  content text,
  section text,
  similarity double precision
)
language sql
stable
as $$
  select
    dc.id,
    dc.document_id,
    d.title as document_title,
    dc.chunk_index,
    dc.content,
    dc.section,
    1 - (dc.embedding <=> query_embedding) as similarity
  from public.doc_chunks dc
  join public.documents d on d.id = dc.document_id
  where dc.embedding is not null
  order by dc.embedding <=> query_embedding
  limit match_count;
$$;

revoke all on function public.match_doc_chunks(vector, int) from public;
grant execute on function public.match_doc_chunks(vector, int) to service_role;

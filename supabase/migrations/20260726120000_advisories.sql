-- Advisory Generator (MS6).

-- No auth yet (MS7), so there's no real signed-in user to attach to
-- approved_by when someone clicks Approve. approved_by_name is a free-text
-- stopgap for human accountability now; approved_by (the real FK) stays
-- null until real auth exists — see app/advisories/actions.ts.
alter table public.advisories add column approved_by_name text;

comment on column public.advisories.approved_by_name is 'Free-text name/role typed by whoever clicked Approve. Stopgap until MS7 auth exists — approved_by (the real FK) stays null until then.';

-- Public read-only sharing (/a/[id]): only published advisories, never drafts.
create policy "advisories_read_anon_published"
  on public.advisories for select
  to anon
  using (published_at is not null);

-- Widen stage to include the advisory generator. Deliberately named
-- 'advisory' (generation, this migration) vs the existing 'advisor' (the
-- RAG chat assistant, MS5) — matches the blueprint's own module names
-- (M3 AI Advisor vs M4 Advisory Generator); easy to confuse, so documented
-- in CLAUDE.md.
alter table public.ai_logs drop constraint ai_logs_stage_check;
alter table public.ai_logs add constraint ai_logs_stage_check
  check (stage in ('interpret', 'anticipate', 'advisor', 'advisory'));

alter table public.review_queue drop constraint review_queue_stage_check;
alter table public.review_queue add constraint review_queue_stage_check
  check (stage in ('interpret', 'anticipate', 'advisor', 'advisory'));

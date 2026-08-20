-- Section K: the weekly Climate-Health Outlook (WHO Module 5's weekly
-- climate-health bulletin). Something focal persons RECEIVE, not only a
-- dashboard they visit -- distribution itself is Section L, not built here.
--
-- Deliberately its own table, not a repurposed `advisories` row: an
-- advisory is per-woreda, flat narrative text. An outlook is region-wide
-- and has real structured data (which woredas changed level, the health
-- risks table with cited rules, the recommended actions list, per-source
-- data vintage) that must be rendered as real facts on the public page --
-- never paraphrased into prose and re-parsed back out. `facts` holds
-- exactly what was computed and fed to the model (deterministically, in
-- code -- never asked of the model, per the explicit "don't ask the model
-- to recall it" instruction); `content` holds the AI-written narrative in
-- the same 3-format x 2-language shape the advisory generator already
-- uses. The approval mechanics (generated_by / approved_by /
-- approved_by_name / published_at = draft-until-approved) are copied
-- verbatim from `advisories` -- explicitly reusing that pattern rather
-- than inventing a second one.
create table public.weekly_outlooks (
  id uuid primary key default gen_random_uuid(),
  period_start date not null,
  period_end date not null,
  content jsonb not null,
  facts jsonb not null,
  generated_by text not null,
  approved_by uuid references public.users(id) on delete set null,
  approved_by_name text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (period_start, period_end)
);

create index weekly_outlooks_period_idx on public.weekly_outlooks(period_start desc);

comment on table public.weekly_outlooks is 'One row per generated weekly bulletin, region-wide (not per-woreda). Section K. Regenerating for the same period_start/period_end replaces nothing -- re-running within the same week is expected to be idempotent-ish via the unique constraint colliding, so a caller must delete-then-regenerate deliberately, not silently overwrite (see app/outlook/actions.ts).';
comment on column public.weekly_outlooks.content is 'AI-written narrative: {whatsapp:{so,en}, radio:{so,en}, memo:{so,en}} -- same shape as advisories'' 3-format x 2-language output, generated in one call so every variant is grounded in the same facts (lib/ai/outlook.ts).';
comment on column public.weekly_outlooks.facts is 'The deterministically-computed structured facts fed to the model AND rendered directly on /o/[id] and /outlook -- health risks with cited rule codes, recommended actions, highest-risk woredas, week-over-week changes, per-source data vintage. Never re-derived from `content`; `content` is prose ABOUT these facts, not a substitute for them.';
comment on column public.weekly_outlooks.generated_by is 'Model/version identifier, e.g. "gpt-4.1" -- never a risk-level source (rule 1), same convention as advisories.generated_by.';
comment on column public.weekly_outlooks.approved_by is 'Null = draft. Set only via the approval action by health_officer/admin (rule 3) -- same convention as advisories.approved_by.';
comment on column public.weekly_outlooks.approved_by_name is 'Human-readable display name typed by whoever approved -- same convention as advisories.approved_by_name.';

alter table public.weekly_outlooks enable row level security;

-- Staff (any authenticated role) can read every outlook, draft or
-- published -- same as advisories_read_all.
create policy "weekly_outlooks_read_all"
  on public.weekly_outlooks for select
  to authenticated
  using (true);

-- Generation is admin-only -- same as advisories_admin_write.
create policy "weekly_outlooks_admin_write"
  on public.weekly_outlooks for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

-- Approval: any health_officer may approve (not region-scoped like
-- advisories_health_officer_approve -- the outlook covers the whole
-- region, not one woreda, so there is no single "own region" to check
-- against; every health_officer is a legitimate approver of a document
-- that concerns their whole area of work).
create policy "weekly_outlooks_health_officer_approve"
  on public.weekly_outlooks for update
  to authenticated
  using (public.current_app_role() = 'health_officer')
  with check (public.current_app_role() = 'health_officer');

-- Public read-only sharing (/o/[id]): only published outlooks, never
-- drafts -- same convention as advisories_read_anon_published.
create policy "weekly_outlooks_read_anon_published"
  on public.weekly_outlooks for select
  to anon
  using (published_at is not null);

-- Widen ai_logs/review_queue stage to include the outlook generator.
alter table public.ai_logs drop constraint ai_logs_stage_check;
alter table public.ai_logs add constraint ai_logs_stage_check
  check (stage in ('interpret', 'anticipate', 'advisor', 'advisory', 'outlook'));

alter table public.review_queue drop constraint review_queue_stage_check;
alter table public.review_queue add constraint review_queue_stage_check
  check (stage in ('interpret', 'anticipate', 'advisor', 'advisory', 'outlook'));

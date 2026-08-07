-- Section E (expansion spec) — the outcome-storage half of forecast
-- verification. hazard_states is already append-only (forecast history is
-- preserved), but there was nowhere to record what actually happened on the
-- ground -- this is that container. Building the container only: no
-- accuracy/match-quality computation or display happens this session (that's
-- Section F, and it stays structurally blocked until this table has real
-- data in it -- see docs/verification-readiness.md).
--
-- Deliberately distinct from ground_reports (schema.sql, still unused): that
-- table is shaped for citizen/field ground-truth reports (photo + free text
-- + structured jsonb, presumably from anyone with the app). health_outcomes
-- is shaped for surveillance data specifically -- a woreda-week case count
-- or confirmed-outbreak record from a named institutional source (PHEM,
-- health bureau, WHO), entered by a named staff member, never a citizen.

create table public.health_outcomes (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id) on delete cascade,
  disease text not null,
  period_start date not null,
  period_end date not null,
  case_count int,
  admission_count int,
  death_count int,
  confirmed boolean,
  confirmation_basis text,
  data_source text not null,
  source_reference text,
  reported_at date,
  entered_by uuid references public.users(id) on delete set null,
  entered_at timestamptz not null default now(),
  notes text,
  check (period_end >= period_start),
  check (case_count is null or case_count >= 0),
  check (admission_count is null or admission_count >= 0),
  check (death_count is null or death_count >= 0)
);

create index health_outcomes_region_disease_period_idx
  on public.health_outcomes(region_id, disease, period_start, period_end);

comment on table public.health_outcomes is 'Section E: surveillance-shaped ground truth (case/admission/death counts, or a confirmed threshold like an outbreak declaration or IPC phase) for a region-disease-period, entered from a named human source. No row is ever inferred, backfilled, or AI-generated -- every one traces to data_source + entered_by. No FK to health_risks: matching a forecast to an outcome is a future query joining on region_id + disease + overlapping period (health_risks.window_start/window_end are also `date`, so the overlap comparison is direct), not a stored relationship -- a single outcome row could plausibly be compared against more than one historical forecast over time, and Section F (match quality / accuracy) is explicitly out of scope until real data exists here.';
comment on column public.health_outcomes.disease is 'Free text, matching health_risks.disease''s convention -- not constrained to the 15 impact_rules diseases, since surveillance reports may cover conditions the rules table doesn''t.';
comment on column public.health_outcomes.confirmed is 'The binary/threshold outcome the spec asks for (e.g. "was an outbreak confirmed", "was flooding confirmed") -- null when this row is a plain count with no threshold judgment attached. What was confirmed is described in confirmation_basis (free text: "IPC Phase 4", "Cholera outbreak declared by Zonal Health Office", "Flood observed in Kelafo town", etc.) rather than fixed columns per hazard type, since real surveillance reports vary in what "confirmed" means far more than a handful of named columns could cover.';
comment on column public.health_outcomes.data_source is 'e.g. "PHEM weekly report", "Regional Health Bureau", "WHO", "Manual entry" -- required, since an outcome with no named source is not verifiable and defeats the point of this table.';
comment on column public.health_outcomes.source_reference is 'Free text pointer into the source (e.g. a report title/date/page, a document filename) -- not a document_id FK, since surveillance PDFs are not (yet) ingested into the documents/doc_chunks RAG corpus.';
comment on column public.health_outcomes.reported_at is 'The date the source report itself was published/covers, distinct from entered_at (when someone typed this row into Degdeg, often well after reported_at for a PDF that arrived late).';
comment on column public.health_outcomes.entered_by is 'Never null in practice (the admin/health_officer who typed it in) -- nullable only so the row survives if that user account is later deleted, matching every other *_by column in this schema.';

alter table public.health_outcomes enable row level security;

-- No anon policy at all -- not public, same default-deny pattern as alerts.
create policy "health_outcomes_admin_all"
  on public.health_outcomes for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

create policy "health_outcomes_health_officer_read"
  on public.health_outcomes for select
  to authenticated
  using (
    public.current_app_role() = 'health_officer'
    and region_id = public.current_app_region_id()
  );

create policy "health_outcomes_health_officer_insert"
  on public.health_outcomes for insert
  to authenticated
  with check (
    public.current_app_role() = 'health_officer'
    and region_id = public.current_app_region_id()
  );

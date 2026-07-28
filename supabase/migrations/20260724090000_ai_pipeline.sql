-- AI-native pipeline (docs/impact-rules-v1.md Part A, revises MS3).
-- Adds AI Stage 1/2 output columns, the human-review queue, and the AI
-- call audit log. Assumes impact_rules has no rows yet (true as of MS2 --
-- the seed migration that populates it runs after this one).

-- hazard_states: AI Stage 1 (interpret) output -------------------------------
alter table public.hazard_states
  add column confidence text check (confidence in ('low', 'medium', 'high')),
  add column reasoning text,
  add column needs_review boolean not null default false;

comment on column public.hazard_states.confidence is 'AI Stage 1 self-reported confidence. Null for non-AI sources (e.g. manual admin entry).';
comment on column public.hazard_states.needs_review is 'True when confidence = low or level = emergency. Excluded from public display until an admin confirms in the admin panel.';

-- impact_rules: Part C fields not in the original Section 5 listing ----------
-- `code` is the stable human-readable citation id (e.g. "FL-01") that AI
-- Stage 2 must cite; `pathway` is the causal-mechanism narrative the AI
-- echoes in its rationale.
alter table public.impact_rules
  add column code text not null unique,
  add column pathway text;

-- Part C's cross-cutting rules (XC-01, XC-02) use hazard = 'any' — widen the
-- MS2 constraint, which only allowed 'drought'/'flood'.
alter table public.impact_rules drop constraint impact_rules_hazard_check;
alter table public.impact_rules add constraint impact_rules_hazard_check
  check (hazard in ('drought', 'flood', 'any'));

comment on column public.impact_rules.code is 'Stable citation id (e.g. FL-01) cited by health_risks.cited_rule_codes.';

-- health_risks: AI Stage 2 (anticipate) grounding ----------------------------
alter table public.health_risks
  add column cited_rule_codes text[] not null default '{}',
  add column needs_review boolean not null default false;

comment on column public.health_risks.cited_rule_codes is 'impact_rules.code values cited by AI Stage 2. Every row must cite at least one (rule 1: grounding, not freestyling).';
comment on column public.health_risks.needs_review is 'True when derived from a needs_review hazard_state, or when risk_level = emergency.';

-- review_queue ---------------------------------------------------------------
create table public.review_queue (
  id uuid primary key default gen_random_uuid(),
  stage text not null check (stage in ('interpret', 'anticipate')),
  region_id uuid references public.regions(id) on delete set null,
  reason text not null,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'resolved', 'dismissed')),
  resolved_by uuid references public.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index review_queue_status_idx on public.review_queue(status);
create index review_queue_region_id_idx on public.review_queue(region_id);

comment on table public.review_queue is 'AI outputs that failed schema/grounding validation after one retry. Reviewed in the admin panel.';

-- ai_logs ---------------------------------------------------------------------
create table public.ai_logs (
  id uuid primary key default gen_random_uuid(),
  stage text not null check (stage in ('interpret', 'anticipate')),
  region_id uuid references public.regions(id) on delete set null,
  model text not null,
  prompt text not null,
  raw_response text,
  validation_result text not null check (
    validation_result in ('valid', 'invalid', 'retry_valid', 'retry_invalid', 'escalated')
  ),
  error text,
  created_at timestamptz not null default now()
);

create index ai_logs_region_id_idx on public.ai_logs(region_id);
create index ai_logs_created_at_idx on public.ai_logs(created_at);

comment on table public.ai_logs is 'Full audit trail of every AI call (rule 4: full logging). Contains raw prompts/responses — admin-only read.';

-- RLS -------------------------------------------------------------------------
alter table public.review_queue enable row level security;

create policy "review_queue_admin_only"
  on public.review_queue for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

alter table public.ai_logs enable row level security;

create policy "ai_logs_admin_only"
  on public.ai_logs for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

-- Ingestion helper: woreda centroids for Open-Meteo lookups -------------------
-- Security definer + revoked from public: only the service role (the
-- forecast cron route) needs this; regular clients query regions/geom
-- directly under the existing regions RLS policy.
create or replace function public.woreda_centroids()
returns table (
  region_id uuid,
  name_en text,
  name_so text,
  lon double precision,
  lat double precision
)
language sql
stable
security definer
set search_path = public
as $$
  select
    id,
    name_en,
    name_so,
    st_x(st_centroid(geom)),
    st_y(st_centroid(geom))
  from public.regions
  where level = 'woreda' and geom is not null;
$$;

revoke all on function public.woreda_centroids() from public;
grant execute on function public.woreda_centroids() to service_role;

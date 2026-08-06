-- Section C (expansion spec) — Recommended Actions layer.
--
-- impact_rules.actions is a flat jsonb array of plain strings (Part C of
-- docs/impact-rules-v1.md never authored an actor, timeframe, or per-action
-- source — just the action text). This structures that into a proper table
-- so the dashboard and advisory generator can show WHO does WHAT, BY WHEN,
-- citing WHICH rule, instead of an unstructured text blob.
--
-- rule_code (not rule_id) is deliberate: AI Stage 2 already thinks in codes
-- (health_risks.cited_rule_codes), and this lets the dashboard/advisory
-- generator query recommended_actions directly by code with no join through
-- impact_rules — which matters for the anon dashboard, since impact_rules
-- itself has no anon read policy (staff-only; the public side never needed
-- rule detail before now, only the bare code as a citation badge).
create table public.recommended_actions (
  id uuid primary key default gen_random_uuid(),
  rule_code text not null references public.impact_rules(code) on delete cascade,
  action_text text not null,
  responsible_actor text,
  timeframe text,
  min_level text check (min_level in ('low', 'watch', 'warning', 'emergency')),
  source_ref text,
  source_document_id uuid references public.documents(id) on delete set null,
  provenance text not null default 'rules_table' check (provenance in ('rules_table', 'sop')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index recommended_actions_rule_code_idx on public.recommended_actions(rule_code);

comment on table public.recommended_actions is 'Section C: risk -> level -> action structure. Migrated from impact_rules.actions (provenance=rules_table); locally-approved SOPs can be added later as provenance=sop rows against the same rule_code, no restructuring needed.';
comment on column public.recommended_actions.min_level is 'Minimum severity at which this action is shown (null = every level). Admin-editable in /admin/actions — implements Section B''s low=routine/watch=enhanced/warning+emergency=full ladder as data, not a hardcoded component rule. Every migrated row starts null (fail open: shown at all levels) since the source rules table never specified a tier — an admin curates this over time.';
comment on column public.recommended_actions.responsible_actor is 'e.g. "Woreda health office", "HEW", "WASH partner", "Zonal EOC". Null if the source action text didn''t specify one — never guessed at migration time.';
comment on column public.recommended_actions.timeframe is 'e.g. "within 7 days", "before onset window". Null if the source action text didn''t specify one — never guessed at migration time.';
comment on column public.recommended_actions.source_ref is 'Free-text evidence reference. Migrated rows inherit their parent rule''s evidence_ref (rule-level, since the seed action strings carry no per-action citation).';
comment on column public.recommended_actions.provenance is 'rules_table = migrated verbatim from impact_rules.actions. sop = added later from a locally-approved Somali Region / Ethiopian health-sector SOP — kept distinguishable from the original rules-table actions.';

alter table public.recommended_actions enable row level security;

-- Staff (broad read, MS2-style).
create policy "recommended_actions_read_all"
  on public.recommended_actions for select
  to authenticated
  using (true);

-- Public dashboard: recommended actions aren't sensitive — same visibility
-- as the health risks they attach to (which are already anon-readable via
-- health_risks_read_anon once needs_review = false).
create policy "recommended_actions_read_anon"
  on public.recommended_actions for select
  to anon
  using (true);

create policy "recommended_actions_admin_write"
  on public.recommended_actions for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

-- Migrate impact_rules.actions (jsonb string array) into one row per action,
-- preserving array order via sort_order. evidence_ref is rule-level, so
-- every migrated action under a rule inherits the same source_ref.
insert into public.recommended_actions (rule_code, action_text, source_ref, provenance, sort_order)
select
  r.code,
  action.value,
  r.evidence_ref,
  'rules_table',
  action.ordinality - 1
from public.impact_rules r
cross join lateral jsonb_array_elements_text(r.actions) with ordinality as action(value, ordinality);

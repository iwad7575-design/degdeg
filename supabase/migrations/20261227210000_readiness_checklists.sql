-- "Prepare" checklists: what to get ready while a hazard is at watch, before the
-- rule's warning-level health risk applies. Not health risks: no level, no time
-- window, not written by the AI, and never counted or cited as one.
--
-- A row can't exist without a clinical reviewer's name and date, so unreviewed
-- wording can't reach the public. The table starts empty, and only a migration
-- or the service role can write to it.

begin;

create table public.readiness_checklists (
  rule_code text primary key references public.impact_rules(code),
  hazard text not null check (hazard in ('drought', 'flood')),
  title_so text not null,
  title_en text not null,
  -- [{"so": "...", "en": "..."}], in display order.
  steps jsonb not null check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) > 0),
  reviewed_by_name text not null check (btrim(reviewed_by_name) <> ''),
  reviewed_at date not null,
  created_at timestamptz not null default now()
);

alter table public.readiness_checklists enable row level security;

revoke all on public.readiness_checklists from anon, authenticated;
grant select on public.readiness_checklists to anon, authenticated;

create policy readiness_checklists_read
  on public.readiness_checklists for select
  to anon, authenticated
  using (true);

commit;

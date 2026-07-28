-- Row Level Security.
--
-- Role/region lookups go through security-definer helpers rather than
-- inline subqueries on public.users, so policies on other tables don't
-- recurse into the (also RLS-protected) users table.

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.users where id = auth.uid();
$$;

create or replace function public.current_app_region_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select region_id from public.users where id = auth.uid();
$$;

grant execute on function public.current_app_role() to authenticated;
grant execute on function public.current_app_region_id() to authenticated;

-- users --------------------------------------------------------------------
alter table public.users enable row level security;

create policy "users_select_self_or_admin"
  on public.users for select
  to authenticated
  using (id = auth.uid() or public.current_app_role() = 'admin');

create policy "users_admin_write"
  on public.users for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

-- regions --------------------------------------------------------------------
alter table public.regions enable row level security;

create policy "regions_read_all"
  on public.regions for select
  to authenticated
  using (true);

create policy "regions_admin_write"
  on public.regions for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

-- hazard_states ----------------------------------------------------------
alter table public.hazard_states enable row level security;

create policy "hazard_states_read_all"
  on public.hazard_states for select
  to authenticated
  using (true);

create policy "hazard_states_admin_write"
  on public.hazard_states for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

-- health_risks -------------------------------------------------------------
alter table public.health_risks enable row level security;

create policy "health_risks_read_all"
  on public.health_risks for select
  to authenticated
  using (true);

create policy "health_risks_admin_write"
  on public.health_risks for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

-- impact_rules ---------------------------------------------------------------
alter table public.impact_rules enable row level security;

create policy "impact_rules_read_all"
  on public.impact_rules for select
  to authenticated
  using (true);

create policy "impact_rules_admin_write"
  on public.impact_rules for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

-- advisories -----------------------------------------------------------------
alter table public.advisories enable row level security;

create policy "advisories_read_all"
  on public.advisories for select
  to authenticated
  using (true);

create policy "advisories_admin_write"
  on public.advisories for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

-- health_officer approval: may only update advisories in their own region,
-- and only to set approval fields (rule 3 — advisories are drafts until a
-- human with health_officer/admin approves).
create policy "advisories_health_officer_approve"
  on public.advisories for update
  to authenticated
  using (
    public.current_app_role() = 'health_officer'
    and region_id = public.current_app_region_id()
  )
  with check (
    public.current_app_role() = 'health_officer'
    and region_id = public.current_app_region_id()
  );

-- documents / doc_chunks (RAG corpus) -----------------------------------------
alter table public.documents enable row level security;

create policy "documents_read_all"
  on public.documents for select
  to authenticated
  using (true);

create policy "documents_admin_write"
  on public.documents for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

alter table public.doc_chunks enable row level security;

create policy "doc_chunks_read_all"
  on public.doc_chunks for select
  to authenticated
  using (true);

create policy "doc_chunks_admin_write"
  on public.doc_chunks for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

-- ground_reports (Phase 2) ----------------------------------------------------
alter table public.ground_reports enable row level security;

create policy "ground_reports_read_all"
  on public.ground_reports for select
  to authenticated
  using (true);

create policy "ground_reports_admin_write"
  on public.ground_reports for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

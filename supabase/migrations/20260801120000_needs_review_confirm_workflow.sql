-- P0-1 (audit follow-up): the admin panel could list needs_review rows but
-- had no way to actually act on one -- no confirm/reject action existed,
-- so rule 3's "excluded from public display until an admin confirms" was
-- only half-true. Adds the columns that action needs to record who decided
-- what and when, plus write access for health_officer (previously
-- hazard_states/health_risks were admin-write only -- health_officer could
-- approve advisories but couldn't touch hazard data at all).

alter table public.hazard_states
  add column confirmed_by uuid references public.users(id) on delete set null,
  add column confirmed_at timestamptz,
  add column review_decision text check (review_decision in ('confirmed', 'rejected'));

comment on column public.hazard_states.confirmed_by is 'Who made the review decision (confirm or reject) -- null if never reviewed.';
comment on column public.hazard_states.confirmed_at is 'When the review decision was made.';
comment on column public.hazard_states.review_decision is 'null = never reviewed. confirmed = needs_review set false, published. rejected = needs_review stays true, hidden, but the decision (and who made it) is now recorded instead of the row silently sitting unreviewed.';

alter table public.health_risks
  add column confirmed_by uuid references public.users(id) on delete set null,
  add column confirmed_at timestamptz,
  add column review_decision text check (review_decision in ('confirmed', 'rejected'));

comment on column public.health_risks.review_decision is 'Cascaded from the parent hazard_states row''s decision when confirmed/rejected via the admin action -- a health risk derived from a rejected hazard assessment is not independently re-reviewed.';

-- health_officer gets the same "review a needs_review row" access admin
-- already has, via hazard_states_admin_write. Unrestricted by region: unlike
-- advisories (which are drafted per-woreda and approved by that woreda's own
-- health_officer), a hazard assessment isn't owned by any one user's region,
-- and the task that requested this didn't ask for region-scoping here.
create policy "hazard_states_health_officer_review"
  on public.hazard_states for update
  to authenticated
  using (public.current_app_role() = 'health_officer')
  with check (public.current_app_role() = 'health_officer');

create policy "health_risks_health_officer_review"
  on public.health_risks for update
  to authenticated
  using (public.current_app_role() = 'health_officer')
  with check (public.current_app_role() = 'health_officer');

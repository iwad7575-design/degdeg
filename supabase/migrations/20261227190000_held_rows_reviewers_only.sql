-- Assessments waiting for review (or rejected) are readable only by the
-- people who review them.
--
-- Until now both tables had `for select to authenticated using (true)`.
-- Sign-up is open, so anyone with an email address could read a held warning
-- and its health risks through the API, even though the pages hide them.
--
-- The policies keep their names and stay `to authenticated`; only the rows
-- they allow change. All views on these tables are security_invoker, so they
-- follow this too. current_app_role() is wrapped in a sub-select so Postgres
-- evaluates it once per query instead of once per row.

begin;

alter policy hazard_states_read_all on public.hazard_states
  using (
    needs_review = false
    or (select public.current_app_role()) in ('admin', 'health_officer')
  );

alter policy health_risks_read_all on public.health_risks
  using (
    needs_review = false
    or (select public.current_app_role()) in ('admin', 'health_officer')
  );

commit;

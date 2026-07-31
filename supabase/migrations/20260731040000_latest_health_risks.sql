-- health_risks accumulates one batch per ingestion run per woreda, same as
-- hazard_states -- but unlike hazard_states, nothing was ever filtering it
-- down to "current" rows. A woreda ingested on two different days ends up
-- with stale health_risks from the superseded assessment still showing
-- alongside the current day's, both on the public dashboard and fed into
-- the advisory generator. Fixed the same way hazard_states already is:
-- a security_invoker view exposing only rows derived from each region's
-- CURRENT latest_hazard_states row, no data deleted, full history kept in
-- the base table for audit purposes.

create view public.latest_health_risks
  with (security_invoker = true)
  as
  select k.*
  from public.health_risks k
  join public.latest_hazard_states h on h.id = k.derived_from_hazard_id;

grant select on public.latest_health_risks to anon, authenticated;

comment on view public.latest_health_risks is 'health_risks rows derived from each region''s current (not superseded) hazard_states row. Use this instead of the base table anywhere "current anticipated risks" are needed -- RegionPanel, the advisory generator.';

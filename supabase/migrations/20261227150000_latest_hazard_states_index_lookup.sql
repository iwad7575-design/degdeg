-- latest_hazard_states read every hazard_states row (about 28,000 on
-- 27 December 2026) to pick the newest per region and hazard. Postgres does
-- not skip through an index for DISTINCT ON, so even with
-- hazard_states_latest_idx the cost was CPU that grew with the table, and the
-- public map sometimes passed anon's 3 s statement timeout. (The comment in
-- 20261227130000 blames a cold cache. Measured since: every block was cached.)
--
-- This looks up the newest row once per region and hazard, straight from that
-- index, so the cost depends on the number of regions, not on history.
--
-- Same columns, same order, same rows. Still security_invoker, so anon's
-- needs_review = false policy filters inside each lookup exactly as before.
-- hazard is limited to these two values by hazard_states_hazard_check: a third
-- hazard type has to be added here as well.
create or replace view public.latest_hazard_states
with (security_invoker = true) as
select
  h.id,
  r.id as region_id,
  h.hazard,
  h.level,
  h.source,
  h.valid_from,
  h.valid_to,
  h.raw_data,
  h.created_at,
  h.confidence,
  h.reasoning,
  h.needs_review,
  h.review_decision,
  h.review_flag
from public.regions r
cross join (values ('drought'::text), ('flood'::text)) as k (hazard)
cross join lateral (
  select *
  from public.hazard_states s
  where s.region_id = r.id
    and s.hazard = k.hazard
  order by s.valid_from desc, s.created_at desc
  limit 1
) h;

-- 1. review_flag: a warning for whoever reviews a held row. It decides nothing:
--    the row stays pending until someone confirms or rejects it.
alter table public.hazard_states
  add column review_flag text check (review_flag in ('stale_forecast'));

comment on column public.hazard_states.review_flag is
  'Note for the reviewer, shown at /admin/hazards. stale_forecast: the river forecast this assessment used was already past its date. Does not affect needs_review or review_decision.';

-- 2. latest_hazard_states never gained review_decision when 20260801120000 added
--    it to the table, but /admin/hazards selects it. That query failed on every
--    load and the page showed "Nothing pending review". Both columns are
--    appended here; everything else in the view is unchanged.
create or replace view public.latest_hazard_states
with (security_invoker = true) as
select distinct on (region_id, hazard)
  id,
  region_id,
  hazard,
  level,
  source,
  valid_from,
  valid_to,
  raw_data,
  created_at,
  confidence,
  reasoning,
  needs_review,
  review_decision,
  review_flag
from public.hazard_states
order by region_id, hazard, valid_from desc, created_at desc;

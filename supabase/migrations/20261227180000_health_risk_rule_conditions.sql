-- Every health risk now records how each condition of the rules it cites was
-- decided: "met" by code, or "assumed" because Degdeg has no data on it
-- (displacement, migration, livestock stress, a facility in the flooded area,
-- inundation, a heatwave). A rule with a condition that is not met or unknown
-- cannot be cited, so those never appear here. Older rows stay null: their
-- conditions were never checked.

alter table public.health_risks add column rule_conditions jsonb;

comment on column public.health_risks.rule_conditions is
  'Per cited rule, how each of its conditions was decided, e.g. {"DR-03": {"hazard": "met", "min_level": "met", "migration": "assumed"}}. assumed = nobody checked it. null = made before 27 December 2026, never checked.';

create or replace view public.latest_health_risks
with (security_invoker = true) as
select
  k.id, k.region_id, k.disease, k.risk_level, k.window_start, k.window_end, k.derived_from_hazard_id,
  k.rationale, k.created_at, k.cited_rule_codes, k.needs_review, k.rule_conditions
from public.health_risks k
join public.latest_hazard_states h on h.id = k.derived_from_hazard_id;

create or replace view public.latest_published_health_risks
with (security_invoker = true) as
select k.*
from public.health_risks k
join public.latest_published_hazard_states h on h.id = k.derived_from_hazard_id
where not k.needs_review;

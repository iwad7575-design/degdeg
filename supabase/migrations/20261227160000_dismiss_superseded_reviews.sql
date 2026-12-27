-- Review items were never cleared when a newer assessment replaced them, so the
-- backlog reached 8,403 with only 26 still about a current assessment. This
-- closes the replaced ones with the reason "superseded". Nothing is deleted.
--
-- Superseded is not a judgement: nobody looked at the item. needs_review stays
-- true, so every one of these rows stays hidden from the public, and
-- confirmed_by / resolved_by stay empty because no person decided it.

alter table public.hazard_states drop constraint hazard_states_review_decision_check;
alter table public.hazard_states add constraint hazard_states_review_decision_check
  check (review_decision in ('confirmed', 'rejected', 'superseded'));
alter table public.health_risks drop constraint health_risks_review_decision_check;
alter table public.health_risks add constraint health_risks_review_decision_check
  check (review_decision in ('confirmed', 'rejected', 'superseded'));

alter table public.review_queue
  add column resolution_reason text check (resolution_reason in ('superseded'));

comment on column public.hazard_states.review_decision is
  'null = never reviewed. confirmed = needs_review set false, published. rejected = needs_review stays true, hidden. superseded = a newer assessment replaced it before anyone reviewed it: needs_review stays true, hidden, confirmed_by is empty.';
comment on column public.health_risks.review_decision is
  'Follows the parent hazard_states row: confirmed or rejected with it, or superseded when it is no longer the current assessment.';
comment on column public.review_queue.resolution_reason is
  'Why an item was closed without a person deciding it. superseded = a newer assessment for the same region and hazard replaced it.';

-- Every held risk whose assessment is no longer the current one.
with current_assessment as (
  select distinct on (region_id, hazard) id
  from public.hazard_states
  order by region_id, hazard, valid_from desc, created_at desc
)
update public.health_risks k
set review_decision = 'superseded', confirmed_at = now()
where k.needs_review
  and k.review_decision is null
  and not exists (select 1 from current_assessment c where c.id = k.derived_from_hazard_id);

with current_assessment as (
  select distinct on (region_id, hazard) id
  from public.hazard_states
  order by region_id, hazard, valid_from desc, created_at desc
)
update public.hazard_states h
set review_decision = 'superseded', confirmed_at = now()
where h.needs_review
  and h.review_decision is null
  and not exists (select 1 from current_assessment c where c.id = h.id);

-- Queue items carry their hazard in the payload, in one of three shapes. An item
-- is superseded once a newer assessment exists for the same region and hazard.
-- One pipeline run writes an item and its assessment within minutes of each
-- other, so "newer" means more than 10 minutes later. Items with no region
-- (weekly outlooks) are never matched and stay pending.
with item as (
  select
    q.id,
    q.region_id,
    q.created_at,
    case when q.stage = 'anticipate' then coalesce(
      (select array_agg(distinct x ->> 'hazard')
         from jsonb_array_elements(q.payload -> 'input' -> 'rules') x
        where x ->> 'hazard' <> 'any'),
      (select array_agg(distinct r.hazard)
         from jsonb_array_elements_text(q.payload -> 'cited_rule_codes') c
         join public.impact_rules r on r.code = c
        where r.hazard <> 'any'),
      case when q.payload -> 'input' -> 'hazardAssessment' ->> 'hazard' is not null
        then array[q.payload -> 'input' -> 'hazardAssessment' ->> 'hazard'] end
    ) end as hazards
  from public.review_queue q
  where q.status = 'pending'
)
update public.review_queue q
set status = 'dismissed', resolution_reason = 'superseded', resolved_at = now()
from item
where item.id = q.id
  and exists (
    select 1
    from public.hazard_states h
    where h.region_id = item.region_id
      and (item.hazards is null or h.hazard = any (item.hazards))
      and h.created_at > item.created_at + interval '10 minutes'
  );

-- Two things that go live with "every warning waits for review".
--
-- 1. The public map shows the last PUBLISHED level. latest_hazard_states returns
--    the newest assessment the caller may read, so signed-in users got a held
--    warning as if it were published while everyone else got the older level.
--    These views give the same published answer to every caller. Whether a newer
--    assessment is held is added by the server (lib/heldAssessments.ts).

create view public.latest_published_hazard_states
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
  h.reasoning
from public.regions r
cross join (values ('drought'::text), ('flood'::text)) as k (hazard)
cross join lateral (
  select *
  from public.hazard_states s
  where s.region_id = r.id
    and s.hazard = k.hazard
    and not s.needs_review
  order by s.valid_from desc, s.created_at desc
  limit 1
) h;

create view public.latest_published_health_risks
with (security_invoker = true) as
select k.*
from public.health_risks k
join public.latest_published_hazard_states h on h.id = k.derived_from_hazard_id
where not k.needs_review;

revoke all on public.latest_published_hazard_states, public.latest_published_health_risks from anon, authenticated;
grant select on public.latest_published_hazard_states, public.latest_published_health_risks to anon, authenticated;

comment on view public.latest_published_hazard_states is
  'The newest published assessment per region and hazard, the same for every caller. For public pages. A newer assessment may be held: pages must say so (lib/heldAssessments.ts).';
comment on view public.latest_published_health_risks is
  'Published health_risks of the assessments in latest_published_hazard_states.';

-- 2. Each daily run closes the review items its new assessment replaces, using
--    the matching rules of 20261227160000. Items this run creates come after the
--    new assessment's valid_from, so they are never closed by it. Service role
--    only: new functions are not executable by anon or authenticated.

create function public.supersede_earlier_reviews(p_hazard_state_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  n record;
begin
  select region_id, hazard, valid_from into strict n
  from public.hazard_states
  where id = p_hazard_state_id;

  update public.health_risks k
  set review_decision = 'superseded', confirmed_at = now()
  from public.hazard_states h
  where h.id = k.derived_from_hazard_id
    and h.region_id = n.region_id
    and h.hazard = n.hazard
    and h.valid_from < n.valid_from
    and k.needs_review
    and k.review_decision is null;

  update public.hazard_states h
  set review_decision = 'superseded', confirmed_at = now()
  where h.region_id = n.region_id
    and h.hazard = n.hazard
    and h.valid_from < n.valid_from
    and h.needs_review
    and h.review_decision is null;

  update public.review_queue q
  set status = 'dismissed', resolution_reason = 'superseded', resolved_at = now()
  where q.region_id = n.region_id
    and q.status = 'pending'
    and q.created_at < n.valid_from
    and case when q.stage = 'anticipate' then coalesce(
      q.payload -> 'input' -> 'hazardAssessment' ->> 'hazard' = n.hazard,
      (select n.hazard = any (array_agg(r.hazard))
         from jsonb_array_elements_text(q.payload -> 'cited_rule_codes') c
         join public.impact_rules r on r.code = c
        where r.hazard <> 'any'),
      true
    ) else true end;
end;
$$;

comment on function public.supersede_earlier_reviews(uuid) is
  'Marks pending review items for the same region and hazard that are older than this assessment as superseded. They stay hidden. Called by the daily forecast run.';

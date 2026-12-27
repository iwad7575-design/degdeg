-- The public map reads latest_hazard_states for every district on every load.
-- With no index matching the view's DISTINCT ON order, that read visited about
-- 25,000 blocks of a 72 MB table, and with a cold cache it could pass anon's 3s
-- statement timeout. The map then drew every district grey.
--
-- The key matches the view's ORDER BY exactly. level and needs_review are
-- included so the map's query (needs_review is anon's RLS filter) can be
-- answered from the index instead of the wide raw_data rows.

create index if not exists hazard_states_latest_idx
  on public.hazard_states (region_id, hazard, valid_from desc, created_at desc)
  include (level, needs_review);

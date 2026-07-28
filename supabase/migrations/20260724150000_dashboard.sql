-- Public dashboard (MS4): read-only anon access, scoped by needs_review, plus
-- two views the map/side-panel query directly.
--
-- Staff (authenticated) already see everything via the existing
-- "read_all to authenticated using (true)" policies from MS2 — that's
-- unchanged and intentional: staff should see needs_review rows so they can
-- go confirm them. Only the new anon policies below are needs_review-scoped.

-- regions: anon can read the whole hierarchy (no needs_review concept here).
create policy "regions_read_anon"
  on public.regions for select
  to anon
  using (true);

-- hazard_states / health_risks: anon only sees confirmed rows (rule 3 —
-- excluded from public display until an admin confirms).
create policy "hazard_states_read_anon"
  on public.hazard_states for select
  to anon
  using (needs_review = false);

create policy "health_risks_read_anon"
  on public.health_risks for select
  to anon
  using (needs_review = false);

-- regions_geojson: geometry as GeoJSON for the map (PostgREST returns raw
-- PostGIS geometry as unusable WKB otherwise). security_invoker so the view
-- still runs under the caller's RLS on the base table.
create view public.regions_geojson
  with (security_invoker = true)
  as
  select
    id,
    name_so,
    name_en,
    level,
    parent_id,
    case when geom is not null then st_asgeojson(geom)::jsonb end as geom
  from public.regions;

grant select on public.regions_geojson to anon, authenticated;

-- latest_hazard_states: most recent row per (region_id, hazard). Used for
-- choropleth coloring and the side panel's "current drought/flood level".
-- security_invoker so anon still only sees needs_review = false rows via the
-- policy above, while staff see everything.
create view public.latest_hazard_states
  with (security_invoker = true)
  as
  select distinct on (region_id, hazard) *
  from public.hazard_states
  order by region_id, hazard, valid_from desc, created_at desc;

grant select on public.latest_hazard_states to anon, authenticated;

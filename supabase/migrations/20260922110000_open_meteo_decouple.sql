-- Decouples Open-Meteo forecast fetching/persistence from rule evaluation,
-- so a multi-country demo layer region with rules_status = 'pending_codesign'
-- still gets its forecast data layer ingested and stored, even though it
-- must never get a hazard level, health risk, advisory, or outlook entry.
-- See supabase/migrations/20260922090000_multi_country_regions.sql.

-- Previously, Open-Meteo's raw forecast was only ever persisted as a
-- side effect of a successful hazard_states insert (spread into
-- hazard_states.raw_data by app/api/ingest/forecast/route.ts's
-- processHazardAssessment) -- if a region never reaches that insert (e.g.
-- a pending_codesign gate, or interpretHazard escalating), the fetched
-- forecast was held in memory for the one request and then discarded,
-- never stored anywhere. This table gives it the same standing as CHIRPS/
-- NDVI/ICPAC/GloFAS: a dedicated, always-written cache table, independent
-- of whether rule evaluation ever runs for that region.
--
-- Unlike those sources, Open-Meteo has no natural per-period idempotency
-- key to upsert against -- it's a 14-day rolling forecast fetched fresh on
-- every cron invocation, not a fixed calendar pentad/dekad. This is
-- therefore an append-only log (one row per fetch), not an upsert-in-place
-- cache; latest_openmeteo_forecast below is how a caller gets "the current
-- reading" without re-deriving it from ordering every row.
create table public.openmeteo_forecast_readings (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id) on delete cascade,
  period_start timestamptz not null,
  period_end timestamptz not null,
  raw_data jsonb not null,
  fetched_at timestamptz not null default now(),
  unique (region_id, fetched_at)
);

comment on table public.openmeteo_forecast_readings is 'Cached per-region Open-Meteo 14-day forecast, persisted independently of rule evaluation -- see app/api/ingest/forecast/route.ts''s processWoreda, which now writes here before the rules_status gate, not after it. Append-only (no natural period to upsert against, unlike CHIRPS/NDVI/ICPAC); latest_openmeteo_forecast gives the most recent row per region.';
comment on column public.openmeteo_forecast_readings.raw_data is 'The OpenMeteoForecast payload as returned by lib/data-sources/openMeteo.ts''s fetchForecast -- same shape RegionPanel.tsx already reads off hazard_states.raw_data for an operational region.';

create index openmeteo_forecast_readings_region_idx on public.openmeteo_forecast_readings(region_id, fetched_at desc);

alter table public.openmeteo_forecast_readings enable row level security;

-- Unlike chirps_rainfall_readings/ndvi_readings/icpac_cdi_readings/
-- glofas_discharge_readings (admin-only -- their only reader is
-- app/dashboard/page.tsx's service-role client, which bypasses RLS),
-- RegionPanel.tsx's pending_codesign forecast display queries
-- latest_openmeteo_forecast directly from the browser's session-scoped
-- (anon-key) client, not the admin client. An admin-only policy here would
-- reproduce a real prior incident: data that renders for a signed-in admin
-- and is invisible to everyone else, including signed-out public visitors
-- (Wits/KEMRI viewing without an account). Same read/write split as
-- hazard_states (hazard_states_read_all + hazard_states_admin_write,
-- supabase/migrations/20260723161700_rls.sql) -- public/broad read, write
-- still gated to admin (the service-role pipeline bypasses RLS regardless;
-- this only stops a browser client from writing here directly).
create policy "openmeteo_forecast_readings_read_all"
  on public.openmeteo_forecast_readings for select
  using (true);

create policy "openmeteo_forecast_readings_admin_write"
  on public.openmeteo_forecast_readings for insert
  to authenticated
  with check (public.current_app_role() = 'admin');

create policy "openmeteo_forecast_readings_admin_update"
  on public.openmeteo_forecast_readings for update
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

create policy "openmeteo_forecast_readings_admin_delete"
  on public.openmeteo_forecast_readings for delete
  to authenticated
  using (public.current_app_role() = 'admin');

grant select on public.openmeteo_forecast_readings to anon, authenticated;

create view public.latest_openmeteo_forecast
  with (security_invoker = true)
  as
  select distinct on (region_id) *
  from public.openmeteo_forecast_readings
  order by region_id, fetched_at desc;

comment on view public.latest_openmeteo_forecast is 'Most recent Open-Meteo forecast reading per region -- mirrors latest_hazard_states'' distinct-on pattern.';

-- security_invoker means this view enforces the base table's RLS for
-- whoever queries it, but a view is still its own object -- it needs this
-- grant in addition to the table's, same as latest_hazard_states
-- (supabase/migrations/20260724150000_dashboard.sql) already does.
grant select on public.latest_openmeteo_forecast to anon, authenticated;

-- region_centroids: a country-spanning replacement for the call site in
-- app/api/ingest/forecast/route.ts that previously used woreda_centroids,
-- whose `where w.level = 'woreda'` + inner join to a parent zone
-- structurally excluded every non-ETH region (no parent_id) and hardcoded
-- ETH's own level name. woreda_centroids itself is left completely
-- untouched below -- still used nowhere else, kept for any future caller
-- that genuinely wants zone-scoped ETH woredas only.
--
-- Filters to level in ('woreda','admin1','admin2') -- the leaf reporting
-- tier in every enabled country (see regions.level's check constraint) --
-- not literally every row with geometry: ETH's 1 region-level + ~9
-- zone-level rows also have geometry but are aggregate parents, not
-- reporting units: they have no independent forecast/hazard meaning
-- distinct from their child woredas', and would otherwise each get their
-- own redundant Open-Meteo fetch + AI interpretation + hazard_states row on
-- every run. No join to a parent zone (unlike woreda_centroids) -- not
-- needed without a zone-name filter, and would wrongly exclude every
-- non-ETH region again (parent_id is null for all of them).
create function public.region_centroids(p_country_iso3 text default null)
returns table (
  id uuid,
  name text,
  country_iso3 text,
  lat double precision,
  lon double precision,
  -- Extra columns beyond the minimal (id, name, country_iso3, lat, lon)
  -- spec -- needed so processWoreda's existing river-context/rule-gating
  -- logic keeps working unchanged for ETH once this RPC replaces
  -- woreda_centroids as its region source. Null for every non-ETH region
  -- today (is_riverine etc. are never populated for them -- see
  -- scripts/gis/tag_riverine_woredas.py, ETH-only).
  name_so text,
  is_riverine boolean,
  river_max_stream_order int,
  river_max_discharge_cms numeric,
  rules_status text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    r.id,
    r.name_en,
    r.country_iso3,
    st_y(st_centroid(r.geom)),
    st_x(st_centroid(r.geom)),
    r.name_so,
    r.is_riverine,
    r.river_max_stream_order,
    r.river_max_discharge_cms,
    r.rules_status
  from public.regions r
  where r.geom is not null
    and r.level in ('woreda', 'admin1', 'admin2')
    and (p_country_iso3 is null or r.country_iso3 = p_country_iso3);
$$;

comment on function public.region_centroids(text) is 'Every leaf-reporting-tier region''s centroid across all enabled countries, optionally filtered to one country_iso3. Unlike woreda_centroids, has no p_zone_name filter and no parent-zone join -- app/api/ingest/forecast/route.ts''s per-zone crons still pass their own zone param nowhere near this function (see 20260922110000''s migration comment / the "do not widen the zone-split crons" instruction this was written against); it is called once per invocation and returns every leaf region regardless of zone, same as before, just no longer ETH-only.';

revoke all on function public.region_centroids(text) from public;
grant execute on function public.region_centroids(text) to service_role;

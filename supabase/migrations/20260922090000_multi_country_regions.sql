-- Multi-country demo layer: adds 6 districts across Kenya, Uganda and South
-- Africa alongside the existing 100 Ethiopian woredas, as a data-layer-only
-- demo. See supabase/migrations/20260723161600_schema.sql for the original
-- Ethiopia-only regions table this extends.

alter table public.regions
  add column country_iso3 text not null default 'ETH',
  add column admin_level text,
  add column rules_status text not null default 'pending_codesign'
    check (rules_status in ('operational', 'pending_codesign'));

comment on column public.regions.country_iso3 is 'ISO 3166-1 alpha-3. Default ETH for backward compatibility with the original single-country schema.';
comment on column public.regions.admin_level is 'Country-specific admin tier label for display (e.g. "ADM1"/"ADM2"), independent of the normalized level column used for cross-country queries.';
comment on column public.regions.rules_status is 'operational: the anticipate/advisor/advisory pipeline runs normally. pending_codesign: data layers ingest and display, but no hazard level, health risk, advisory, or outlook entry is ever generated -- enforced server-side in app/api/ingest/forecast/route.ts, app/advisories/actions.ts, app/outlook/actions.ts, app/admin/hazards/actions.ts, not just hidden in the UI.';

-- level's original check only allowed the ETH 3-tier hierarchy (region ->
-- zone -> woreda). 'admin1'/'admin2' are generic, country-agnostic leaf
-- tiers for the non-ETH demo regions -- deliberately NOT reusing 'woreda'
-- for e.g. a Kenyan county, which would falsify this column's own meaning.
alter table public.regions
  drop constraint regions_level_check,
  add constraint regions_level_check
    check (level in ('region', 'zone', 'woreda', 'admin1', 'admin2'));

-- Backfill: every existing row is one of the 100 ETH woredas, their parent
-- zones, or the single Somali region row -- all already operational.
update public.regions set rules_status = 'operational';

-- Idempotency key for the general multi-country boundary ingest script
-- (scripts/gis/ingest_admin_boundaries.py) and the RPC below.
alter table public.regions add constraint regions_country_name_unique
  unique (country_iso3, name_en);

create index regions_country_iso3_idx on public.regions(country_iso3);

-- Idempotent upsert for scripts/gis/ingest_admin_boundaries.py, keyed by
-- (country_iso3, name_en) per the unique constraint above. Mirrors
-- upsert_region_geom's GeoJSON normalization, but is a real upsert --
-- upsert_region_geom is a plain insert, only ever used once for the
-- original ETH seed (scripts/seed-regions.ts) and left unchanged.
-- rules_status is deliberately NOT a parameter here and is never touched on
-- conflict: a re-run that only refreshes geometry must never silently reset
-- a region a human has since marked operational via national co-design.
create or replace function public.upsert_region_admin(
  p_country_iso3 text,
  p_name_en text,
  p_name_so text,
  p_level text,
  p_admin_level text,
  p_geojson jsonb
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into public.regions (country_iso3, name_so, name_en, level, admin_level, parent_id, geom)
  values (
    p_country_iso3,
    p_name_so,
    p_name_en,
    p_level,
    p_admin_level,
    null,
    case when p_geojson is null then null
         else st_multi(st_setsrid(st_geomfromgeojson(p_geojson::text), 4326))
    end
  )
  on conflict (country_iso3, name_en) do update set
    name_so = excluded.name_so,
    level = excluded.level,
    admin_level = excluded.admin_level,
    geom = excluded.geom
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.upsert_region_admin(text, text, text, text, text, jsonb) from public;
grant execute on function public.upsert_region_admin(text, text, text, text, text, jsonb) to service_role;

-- source_coverage: explicit "this source doesn't cover this region" marker,
-- distinct from "no reading yet" (which is just the absence of a row in
-- e.g. icpac_cdi_readings). One row here = not covered; no row = normal.
-- Deliberately a standalone table rather than a value inside a per-dekad
-- reading table, so it never interferes with those tables' own
-- period-keyed idempotency/upsert logic.
create table public.source_coverage (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id) on delete cascade,
  source_id text not null,
  status text not null check (status in ('source_not_available')),
  note text,
  updated_at timestamptz not null default now(),
  unique (region_id, source_id)
);

comment on table public.source_coverage is 'Explicit "not covered by this source" marker per region, e.g. ICPAC (IGAD-only) does not cover South Africa. Presence of a row means not covered; absence means normal (either has data or is simply not ingested yet).';

alter table public.source_coverage enable row level security;

create policy "source_coverage_read_all"
  on public.source_coverage for select
  using (true);

grant select on public.source_coverage to anon, authenticated;

-- regions_geojson view: expose the new columns to the dashboard and the
-- Python ingest scripts (which read geometry through this view, not the
-- base table directly -- see scripts/gis/ingest_chirps.py etc).
--
-- CREATE OR REPLACE VIEW requires the existing columns to keep their exact
-- names AND positions -- it can only APPEND new columns at the end, never
-- insert them in the middle (confirmed against Postgres's own documented
-- restriction, not assumed). The original view's 6th/last column was geom
-- (id, name_so, name_en, level, parent_id, geom) -- geom stays there below;
-- country_iso3/admin_level/rules_status are appended after it, not before.
-- An earlier draft of this migration put them before geom and would have
-- failed outright with "cannot change name of view column" the moment this
-- ran. Column order has no effect on app/dashboard/page.tsx's .select() or
-- scripts/gis's queries either way -- PostgREST/postgrest-py resolve by
-- name, not position -- so this fix is SQL-only.
create or replace view public.regions_geojson
  with (security_invoker = true)
  as
  select
    id,
    name_so,
    name_en,
    level,
    parent_id,
    case when geom is not null then st_asgeojson(geom)::jsonb end as geom,
    country_iso3,
    admin_level,
    rules_status
  from public.regions;

-- woreda_centroids: add rules_status so app/api/ingest/forecast/route.ts can
-- gate per-region rule evaluation explicitly (defense in depth -- the inner
-- join to a parent zone below already structurally excludes the new
-- countries' regions, since they have no parent_id, but this also covers
-- any future ETH region added pending co-design).
drop function if exists public.woreda_centroids(text);

create function public.woreda_centroids(p_zone_name text default null)
returns table (
  region_id uuid,
  name_en text,
  name_so text,
  lon double precision,
  lat double precision,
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
    w.id,
    w.name_en,
    w.name_so,
    st_x(st_centroid(w.geom)),
    st_y(st_centroid(w.geom)),
    w.is_riverine,
    w.river_max_stream_order,
    w.river_max_discharge_cms,
    w.rules_status
  from public.regions w
  join public.regions z on z.id = w.parent_id
  where w.level = 'woreda'
    and w.geom is not null
    and (p_zone_name is null or z.name_en ilike p_zone_name);
$$;

comment on function public.woreda_centroids(text) is 'p_zone_name filters to woredas whose parent zone matches (case-insensitive); null returns every woreda. Gained the riverine columns 2026-08-18, rules_status 2026-09-22 (multi-country demo layer -- see regions.rules_status).';

revoke all on function public.woreda_centroids(text) from public;
grant execute on function public.woreda_centroids(text) to service_role;

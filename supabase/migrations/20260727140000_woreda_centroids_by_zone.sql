-- Zone-scoped forecast ingestion: the cron is being split into 11 staggered
-- per-zone invocations (see vercel.json) instead of one run against all 100
-- woredas, since a single run couldn't reliably clear Open-Meteo's
-- concurrent-request throttling inside the 300s function timeout. This adds
-- an optional zone filter to woreda_centroids() so the ingestion route can
-- ask for just one zone's ~9-14 woredas.

alter table public.ingestion_runs add column zone text;

comment on column public.ingestion_runs.zone is 'Zone name the run was scoped to (matches the ?zone= query param); null for an unscoped all-woreda run.';

drop function if exists public.woreda_centroids();

create function public.woreda_centroids(p_zone_name text default null)
returns table (
  region_id uuid,
  name_en text,
  name_so text,
  lon double precision,
  lat double precision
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
    st_y(st_centroid(w.geom))
  from public.regions w
  join public.regions z on z.id = w.parent_id
  where w.level = 'woreda'
    and w.geom is not null
    and (p_zone_name is null or z.name_en ilike p_zone_name);
$$;

comment on function public.woreda_centroids(text) is 'p_zone_name filters to woredas whose parent zone matches (case-insensitive); null returns every woreda, unchanged from the original zero-arg version.';

revoke all on function public.woreda_centroids(text) from public;
grant execute on function public.woreda_centroids(text) to service_role;

-- Riverine tagging (Section N flood work, step 1 of the GloFAS-precursor
-- pattern): a one-time, static spatial join between our woreda polygons and
-- HydroSHEDS/HydroRIVERS v1.0 Africa (Lehner & Grill 2013,
-- data.hydrosheds.org/file/HydroRIVERS/HydroRIVERS_v10_af_shp.zip, free
-- direct download, no account -- confirmed live), computed once by
-- scripts/gis/tag_riverine_woredas.py and never re-run on a schedule (the
-- river network doesn't move). Durable columns on `regions`, not a cache
-- table -- this isn't a time-series reading like the other EO sources.
--
-- Basin naming is deliberately NOT derived from HydroRIVERS' own MAIN_RIV
-- field or a NEXT_DOWN flow trace -- both were tried and rejected: MAIN_RIV
-- groups reaches far too coarsely to distinguish named rivers at this
-- resolution, and tracing NEXT_DOWN downstream produced hydrologically
-- implausible results (Shabelle and Genale-Dawa/Jubba are known-separate
-- systems that don't confluence, but the trace showed nearly every zone's
-- major reaches as "connected" to both -- not trustworthy). Basin identity
-- instead comes from the woreda's own administrative zone name (Ethiopia's
-- Somali Region zones are themselves named after these rivers -- "Shabelle"
-- zone, "Fafan" zone; "Liban" zone is where Dolo Ado sits on the
-- well-documented Genale-Dawa river), cross-checked against real geography,
-- not claimed as an automated hydrological derivation.

alter table public.regions add column is_riverine boolean;
alter table public.regions add column river_basin text check (river_basin in ('shabelle', 'fafan', 'genale', 'other'));
alter table public.regions add column river_max_stream_order int;
alter table public.regions add column river_max_discharge_cms numeric;
alter table public.regions add column river_data_source text;
alter table public.regions add column river_data_computed_at timestamptz;

comment on column public.regions.is_riverine is 'Whether a HydroRIVERS reach at Strahler stream order >=5 (empirically chosen threshold -- see scripts/gis/tag_riverine_woredas.py -- to separate major rivers from minor tributaries/creeks in this region''s actual order distribution, which tops out at 7) intersects this woreda''s polygon. Null for non-woreda rows (region/zone).';
comment on column public.regions.river_basin is E'''shabelle''/''fafan''/''genale'' where basin identity could be reasonably inferred from the woreda''s zone (see migration header for why this isn''t automated from the river network itself); ''other'' means a major river reach is present but which named river it is wasn''t confidently determined from available data -- NOT a claim that no major river exists. Null when is_riverine is false or null.';
comment on column public.regions.river_max_stream_order is 'Highest Strahler stream order (HydroRIVERS ORD_STRA) among reaches intersecting this woreda -- a relative size proxy, not an absolute one.';
comment on column public.regions.river_max_discharge_cms is 'Highest HydroRIVERS long-term average discharge (DIS_AV_CMS, m3/s) among intersecting reaches -- HydroSHEDS'' own long-term modeled estimate, not an observation.';
comment on column public.regions.river_data_source is 'Attribution, per the HydroSHEDS licence (attribution required): "HydroSHEDS / HydroRIVERS v1.0 (Lehner & Grill 2013), data.hydrosheds.org".';

-- woreda_centroids() gains the riverine columns so the forecast-ingest
-- route (already the one caller building the per-woreda flood/drought
-- prompt) can read them for free alongside lat/lon, instead of a second
-- round-trip per woreda.
drop function if exists public.woreda_centroids(text);

create function public.woreda_centroids(p_zone_name text default null)
returns table (
  region_id uuid,
  name_en text,
  name_so text,
  lon double precision,
  lat double precision,
  is_riverine boolean,
  river_basin text,
  river_max_stream_order int,
  river_max_discharge_cms numeric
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
    w.river_basin,
    w.river_max_stream_order,
    w.river_max_discharge_cms
  from public.regions w
  join public.regions z on z.id = w.parent_id
  where w.level = 'woreda'
    and w.geom is not null
    and (p_zone_name is null or z.name_en ilike p_zone_name);
$$;

comment on function public.woreda_centroids(text) is 'p_zone_name filters to woredas whose parent zone matches (case-insensitive); null returns every woreda. Gained the riverine columns 2026-08-18 -- see regions.is_riverine etc.';

revoke all on function public.woreda_centroids(text) from public;
grant execute on function public.woreda_centroids(text) to service_role;

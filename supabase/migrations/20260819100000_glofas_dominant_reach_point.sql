-- Durable dominant-reach sample point for GloFAS extraction, computed once by
-- scripts/gis/tag_riverine_woredas.py (same script, same run, as the rest of
-- the riverine columns -- re-run once after this migration to backfill).
--
-- Why this needs to exist as its own stored point rather than re-deriving it
-- daily inside scripts/gis/ingest_glofas.py: the "dominant reach" is the
-- highest-Strahler-order HydroRIVERS reach intersecting a woreda, and the
-- sample point is that reach's interpolated midpoint -- computing this
-- requires the full HydroRIVERS Africa shapefile loaded and spatially joined
-- against every woreda polygon, exactly what tag_riverine_woredas.py already
-- does once. Re-downloading/re-joining that on every daily GloFAS run would
-- be wasted compute for a point that never moves (the river network is
-- static, same reasoning as is_riverine/river_basin/etc. on this table).
alter table public.regions add column river_dominant_reach_lon double precision;
alter table public.regions add column river_dominant_reach_lat double precision;

comment on column public.regions.river_dominant_reach_lon is 'Longitude of the interpolated midpoint of this woreda''s dominant (highest Strahler order) intersecting HydroRIVERS reach -- the point scripts/gis/ingest_glofas.py samples GloFAS discharge at (via a 5x5 grid-cell neighborhood-max search, not a naive single-point lookup -- see docs/data-sources.md for why: a reach midpoint on a 0.05deg grid can snap to an off-channel cell). Null when is_riverine is false or null.';
comment on column public.regions.river_dominant_reach_lat is 'Latitude counterpart to river_dominant_reach_lon.';

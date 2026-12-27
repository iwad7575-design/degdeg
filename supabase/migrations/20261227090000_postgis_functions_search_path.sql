-- Prepares our functions for PostGIS moving from public to extensions.
--
-- Supabase's security advisor flags public.spatial_ref_sys
-- (rls_disabled_in_public). It is PostGIS's own lookup table of coordinate
-- systems, created by "create extension postgis" in
-- 20260723161500_extensions.sql, and it is owned by supabase_admin. This
-- migration therefore does NOT enable RLS, add policies or revoke grants on
-- it: the first two fail with "must be owner of table spatial_ref_sys", and
-- the revoke only prints a warning and changes nothing. The supported fix is
-- for Supabase Support to move PostGIS into the extensions schema, which the
-- Data API doesn't expose:
-- https://supabase.com/kb/troubleshooting/security-advisor-flags-spatial_ref_sys-and-other-postgis-objects-in-the-public-schema-f9d408
--
-- These four functions call st_* functions with search_path pinned to
-- public, so they would fail as soon as PostGIS moves (and the forecast cron
-- with them, via woreda_centroids/region_centroids). Adding extensions works
-- both before and after the move, so this must be applied BEFORE it.
-- Bodies, grants and security definer are unchanged.
alter function public.upsert_region_geom(text, text, text, uuid, jsonb)
  set search_path = public, extensions;

alter function public.upsert_region_admin(text, text, text, text, text, jsonb)
  set search_path = public, extensions;

alter function public.woreda_centroids(text)
  set search_path = public, extensions;

alter function public.region_centroids(text)
  set search_path = public, extensions;

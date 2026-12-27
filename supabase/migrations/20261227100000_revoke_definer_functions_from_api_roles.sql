-- Closes direct API access to the security definer functions that only the
-- service role (or a trigger) needs.
--
-- These functions bypass RLS. Their own migrations did "revoke all ... from
-- public", but Supabase's default privileges also grant EXECUTE on every new
-- public function directly to anon and authenticated, and revoking from
-- public doesn't touch those grants. Until now anyone with the anon key
-- could call upsert_region_geom / upsert_region_admin through /rest/v1/rpc
-- and insert or overwrite map boundaries.
--
-- Every caller uses the service role, which keeps its own explicit grant:
-- lib/data-sources/openMeteo.ts (via app/api/ingest/forecast),
-- scripts/seed-regions.ts, scripts/gis/ingest_admin_boundaries.py.
revoke execute on function
  public.upsert_region_geom(text, text, text, uuid, jsonb),
  public.upsert_region_admin(text, text, text, text, text, jsonb),
  public.woreda_centroids(text),
  public.region_centroids(text)
from public, anon, authenticated;

-- Only ever fired by the on_auth_user_created trigger. Postgres checks
-- EXECUTE on a trigger function when the trigger is created, not when it
-- fires, so signups are unaffected.
revoke execute on function public.handle_new_auth_user()
from public, anon, authenticated;

-- Deliberately NOT revoked: current_app_role() and current_app_region_id().
-- RLS policies call them as the signed-in user, so authenticated must keep
-- EXECUTE or every staff policy fails.

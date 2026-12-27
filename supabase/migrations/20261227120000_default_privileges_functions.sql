-- New functions in public are not callable through the API unless a migration
-- grants it. Supabase's defaults gave anon and authenticated EXECUTE on every
-- new function, which is how four admin-only SECURITY DEFINER functions ended
-- up callable by anyone (see 20261227100000).
--
-- Two statements because there are two separate sources of the privilege:
--   1. Postgres's own built-in default grants EXECUTE to PUBLIC. It can only be
--      removed globally: a per-schema revoke of it has no effect.
--   2. Supabase's per-schema default grants anon and authenticated directly.
-- service_role keeps its own default grant, so server code is unaffected.
--
-- Applies to functions created by postgres (every migration). Existing
-- functions are unchanged, and so are functions created by supabase_admin,
-- whose defaults only Supabase can change.

alter default privileges for role postgres
  revoke execute on functions from public;

alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;

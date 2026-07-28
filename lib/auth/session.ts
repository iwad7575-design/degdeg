import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CurrentUser, UserRole } from "./types";

export type { CurrentUser, UserRole } from "./types";
export { hasRole, USER_ROLES } from "./types";

/**
 * Server-side "who's signed in" check. Uses auth.getUser() (not
 * getSession()) so the JWT is revalidated against Supabase Auth rather than
 * trusting a possibly-stale cookie — the Supabase-recommended pattern for
 * server-side authorization checks.
 *
 * Returns null if not signed in, or if signed in but somehow missing a
 * public.users profile row (shouldn't happen once the MS7 auth trigger is
 * applied — see supabase/migrations/20260727090000_auth.sql).
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("users")
    .select("role, region_id")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) return null;

  return {
    id: user.id,
    email: user.email ?? null,
    role: profile.role as UserRole,
    regionId: profile.region_id,
  };
}

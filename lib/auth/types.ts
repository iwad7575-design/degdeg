// Pure types + logic, safe to import from client components. The actual
// session lookup (which needs cookies/DB access) lives in session.ts,
// which is "server-only" and must never be imported here or from a client
// component — see that file's comment.

export const USER_ROLES = ["admin", "health_officer", "drm", "viewer"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export type CurrentUser = {
  id: string;
  email: string | null;
  role: UserRole;
  regionId: string | null;
};

export function hasRole(user: CurrentUser | null, roles: UserRole[]): boolean {
  return user !== null && roles.includes(user.role);
}

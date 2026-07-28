-- Auth (MS7): auto-provision a public.users profile row for every new
-- Supabase Auth signup, since users.role is not-null with no default.
--
-- New signups get role='viewer' (least privilege) — there is no
-- self-service way to become health_officer/admin. To promote the first
-- admin after they've signed in once via magic link:
--
--   update public.users set role = 'admin' where id =
--     (select id from auth.users where email = 'you@example.com');
--
-- No other schema/RLS changes are needed for this milestone — the
-- policies added in MS2 (hazard_states_admin_write, advisories_admin_write,
-- advisories_health_officer_approve, users_select_self_or_admin, etc.)
-- already encode exactly the access rules this milestone asks for; they've
-- just been unreachable until now because nothing signed in as anyone.

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, role)
  values (new.id, 'viewer')
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

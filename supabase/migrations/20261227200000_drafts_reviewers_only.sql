-- Unpublished advisories and outlooks are readable only by the people who
-- approve them. Until now any signed-in account could read them. Published ones
-- stay readable by everyone. Same shape as 20261227190000.

begin;

alter policy advisories_read_all on public.advisories
  using (
    published_at is not null
    or (select public.current_app_role()) in ('admin', 'health_officer')
  );

alter policy weekly_outlooks_read_all on public.weekly_outlooks
  using (
    published_at is not null
    or (select public.current_app_role()) in ('admin', 'health_officer')
  );

commit;

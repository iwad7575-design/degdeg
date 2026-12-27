-- Each checklist shows its version and whether the Regional Health Bureau has
-- reviewed it. No date means that review is still pending, so a checklist can't
-- look endorsed by default.

begin;

alter table public.readiness_checklists
  add column version integer not null default 1 check (version > 0),
  add column bureau_reviewed_at date;

commit;

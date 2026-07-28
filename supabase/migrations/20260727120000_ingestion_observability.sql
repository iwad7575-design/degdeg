-- Ingestion observability. The forecast-ingestion route (app/api/ingest/
-- forecast) processes every woreda on every run; these tables record
-- run-level timing/counts and per-woreda failures so cron health can be
-- checked from the database instead of tailing Vercel function logs.
--
-- Deliberately separate from review_queue: review_queue is specifically AI
-- Stage 1/2 output that failed schema/grounding validation (rule 2/1).
-- ingestion_errors is a different failure mode entirely -- unexpected
-- pipeline errors (forecast fetch failures, DB insert failures, exceptions)
-- that have nothing to do with AI output quality.

create table public.ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null,
  finished_at timestamptz,
  total_woredas int not null,
  succeeded_count int not null default 0,
  failed_count int not null default 0,
  created_at timestamptz not null default now()
);

comment on table public.ingestion_runs is 'One row per /api/ingest/forecast invocation. finished_at stays null if the run itself was killed (e.g. function timeout) before completing.';

create table public.ingestion_errors (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.ingestion_runs(id) on delete cascade,
  region_id uuid references public.regions(id) on delete set null,
  error text not null,
  created_at timestamptz not null default now()
);

create index ingestion_errors_run_id_idx on public.ingestion_errors(run_id);

comment on table public.ingestion_errors is 'Per-woreda failures during a forecast-ingestion run (fetch/DB/exception) -- not AI validation failures, see review_queue for those.';

alter table public.ingestion_runs enable row level security;

create policy "ingestion_runs_admin_only"
  on public.ingestion_runs for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

alter table public.ingestion_errors enable row level security;

create policy "ingestion_errors_admin_only"
  on public.ingestion_errors for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

-- Core schema (blueprint Section 5).
-- Enum-like fields use text + check constraints rather than native Postgres
-- enums, so new values can be added later without an ALTER TYPE migration.

create table public.regions (
  id uuid primary key default gen_random_uuid(),
  name_so text not null,
  name_en text not null,
  level text not null check (level in ('region', 'zone', 'woreda')),
  parent_id uuid references public.regions(id) on delete restrict,
  geom geometry(MultiPolygon, 4326),
  created_at timestamptz not null default now()
);

create index regions_parent_id_idx on public.regions(parent_id);
create index regions_geom_idx on public.regions using gist(geom);

comment on table public.regions is 'Administrative hierarchy: region (admin1) -> zone (admin2) -> woreda (admin3).';

-- Users mirror auth.users 1:1 and carry app-level role + region scope.
-- Created before tables that reference it (advisories.approved_by, ground_reports.reporter_id).
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'health_officer', 'drm', 'viewer')),
  region_id uuid references public.regions(id) on delete set null,
  org text,
  created_at timestamptz not null default now()
);

create index users_region_id_idx on public.users(region_id);

create table public.hazard_states (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id) on delete cascade,
  hazard text not null check (hazard in ('drought', 'flood')),
  level text not null check (level in ('low', 'watch', 'warning', 'emergency')),
  source text not null,
  valid_from timestamptz not null,
  valid_to timestamptz not null,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (valid_to >= valid_from)
);

create index hazard_states_region_id_idx on public.hazard_states(region_id);
create index hazard_states_lookup_idx on public.hazard_states(region_id, hazard, valid_from, valid_to);

create table public.health_risks (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id) on delete cascade,
  disease text not null,
  risk_level text not null check (risk_level in ('low', 'watch', 'warning', 'emergency')),
  window_start date not null,
  window_end date not null,
  derived_from_hazard_id uuid references public.hazard_states(id) on delete set null,
  rationale text not null,
  created_at timestamptz not null default now(),
  check (window_end >= window_start)
);

create index health_risks_region_id_idx on public.health_risks(region_id);
create index health_risks_derived_from_idx on public.health_risks(derived_from_hazard_id);

create table public.impact_rules (
  id uuid primary key default gen_random_uuid(),
  hazard text not null check (hazard in ('drought', 'flood')),
  condition jsonb not null,
  disease text not null,
  lead_time_weeks int4range not null,
  actions jsonb not null default '[]'::jsonb,
  evidence_ref text,
  created_at timestamptz not null default now()
);

comment on column public.impact_rules.condition is 'Structured trigger condition evaluated by lib/risk-engine, e.g. {"level": "warning", "sustained_dekads": 2}.';
comment on column public.impact_rules.lead_time_weeks is 'Anticipated onset window, e.g. [2,6) for "+2-6 weeks".';

create table public.advisories (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id) on delete cascade,
  lang text not null check (lang in ('so', 'en')),
  audience text not null check (audience in ('whatsapp', 'radio', 'memo')),
  content text not null,
  generated_by text not null,
  approved_by uuid references public.users(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create index advisories_region_id_idx on public.advisories(region_id);

comment on column public.advisories.generated_by is 'Model/version identifier that produced the narrative, e.g. "gpt-4o-2026-01" — never a risk-level source (rule 1).';
comment on column public.advisories.approved_by is 'Null = draft. Set only via the approval action by health_officer/admin (rule 3).';

-- RAG corpus (M3).
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  source text,
  lang text check (lang in ('so', 'en')),
  created_at timestamptz not null default now()
);

create table public.doc_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  chunk_index int not null,
  content text not null,
  embedding vector(1536),
  created_at timestamptz not null default now(),
  unique (document_id, chunk_index)
);

create index doc_chunks_embedding_idx on public.doc_chunks
  using hnsw (embedding vector_cosine_ops);

comment on column public.doc_chunks.embedding is 'Dimension 1536 assumes an OpenAI-compatible text-embedding-3-small model; change if AI_API_KEY points elsewhere.';

-- Phase 2 (M5) — included now since it is part of the Section 5 schema.
create table public.ground_reports (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id) on delete cascade,
  reporter_id uuid references public.users(id) on delete set null,
  type text not null,
  content text,
  media_url text,
  structured jsonb,
  created_at timestamptz not null default now()
);

create index ground_reports_region_id_idx on public.ground_reports(region_id);

-- Seed-time helper: inserts a region row with a GeoJSON geometry, normalizing
-- Polygon -> MultiPolygon to match the column type. Security definer + revoked
-- from public so only the service role (seed/ingest scripts) can call it —
-- regular clients still go through the regions RLS policy below.
create or replace function public.upsert_region_geom(
  p_name_so text,
  p_name_en text,
  p_level text,
  p_parent_id uuid,
  p_geojson jsonb
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into public.regions (name_so, name_en, level, parent_id, geom)
  values (
    p_name_so,
    p_name_en,
    p_level,
    p_parent_id,
    case when p_geojson is null then null
         else st_multi(st_setsrid(st_geomfromgeojson(p_geojson::text), 4326))
    end
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.upsert_region_geom(text, text, text, uuid, jsonb) from public;
grant execute on function public.upsert_region_geom(text, text, text, uuid, jsonb) to service_role;

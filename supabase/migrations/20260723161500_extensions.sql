-- Spatial types for region boundaries (M1 map) and vector search for the RAG corpus (M3).
create extension if not exists postgis;
create extension if not exists vector;

-- gen_random_uuid() for primary key defaults. Supabase projects ship with
-- this pre-enabled, but declare it explicitly so migrations are portable.
create extension if not exists pgcrypto;

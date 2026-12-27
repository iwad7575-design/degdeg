# Production deploy (MS8)

One-time checklist for standing up a real Supabase project + Vercel deployment. Everything below is written to be run by you against your own infrastructure — nothing in this repo talks to a live Supabase/Vercel project on its own.

## 1. Supabase production project

### 1a. Create the project and apply migrations

```bash
npm install -g supabase
supabase login
supabase link --project-ref <your-project-ref>   # from the Supabase dashboard URL
supabase db push                                  # applies every file in supabase/migrations/, in order
```

`supabase db push` applies migrations in filename order. As of MS8 that's:

| # | File | What it adds |
|---|---|---|
| 1 | `20260723161500_extensions.sql` | `postgis`, `pgvector` extensions |
| 2 | `20260723161600_schema.sql` | Core tables (`regions`, `users`, `hazard_states`, `health_risks`, `impact_rules`, `advisories`, `documents`, `doc_chunks`, `ground_reports`) |
| 3 | `20260723161700_rls.sql` | Row Level Security policies for all of the above |
| 4 | `20260724090000_ai_pipeline.sql` | AI Stage 1/2 columns (`confidence`, `reasoning`, `needs_review`, `cited_rule_codes`), `review_queue`, `ai_logs` |
| 5 | `20260724090100_seed_impact_rules.sql` | Seeds the 15 impact rules (FL-01..06, DR-01..07, XC-01..02) |
| 6 | `20260724150000_dashboard.sql` | Anon read policies + `regions_geojson`/`latest_hazard_states` views |
| 7 | `20260725100000_advisor_rag.sql` | RAG corpus RLS + `match_doc_chunks` |
| 8 | `20260726120000_advisories.sql` | `approved_by_name`, public advisory sharing policy |
| 9 | `20260727090000_auth.sql` | Auto-provisions `public.users` row on signup (`role='viewer'`) |

Verify: `supabase db push --dry-run` first if you want to preview, or just check the dashboard's Table Editor afterward for all 9 tables + `impact_rules` populated with 15 rows.

### 1b. Auth URL configuration (manual — not code-managed)

In the Supabase dashboard: **Authentication → URL Configuration**

- **Site URL**: your production domain (e.g. `https://degdeg.vercel.app` or your custom domain)
- **Redirect URLs**: add `<your-domain>/auth/callback` (and keep `http://localhost:3000/auth/callback` if you still want local dev to work)

Magic-link sign-in will silently fail post-click if this isn't set — there's no error surfaced client-side, so do this before you demo auth-gated pages.

### 1c. Seed the region hierarchy

```bash
npm run seed:regions -- \
  --adm1=./data/eth_adm1.geojson \
  --adm2=./data/eth_adm2.geojson \
  --adm3=./data/eth_adm3.geojson
```

Boundary files come from HDX's [Ethiopia COD-AB dataset](https://data.humdata.org/dataset/cod-ab-eth) (admin levels 1-3) — download them yourself, HDX has no stable direct-download URL. Run this against production by pointing `.env.local` (or your shell env) at the production `NEXT_PUBLIC_SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` when invoking `tsx`.

### 1d. Ingest the RAG corpus (optional, needed for `/advisor`)

```bash
npm run ingest:docs
```

Reads PDFs from `corpus/` (gitignored). Requires `OPENAI_API_KEY` set (same key used for generation).

### 1e. Inviting people

Sign-up is off (Supabase, Authentication, "Allow new users to sign up"), so every account starts with an invitation:

1. Set up custom SMTP first (Authentication, Emails, SMTP Settings). Supabase's built-in email only delivers to members of your Supabase organisation, for invitations and for sign-in links.
2. Supabase dashboard, Authentication, Users, "Invite user".
3. The "Invite user" email template must link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite`. With Supabase's default link the person arrives signed out.
4. They start as `viewer`. Change the role with the SQL below.

An invited person can't sign in from `/login` until they have opened the invitation link.

### 1f. Promote your first admin

New accounts default to `role='viewer'`. After the account you want as admin has signed in once:

```sql
update public.users set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

Run this in the Supabase SQL editor. There's no UI for this yet (tracked as a known gap in CLAUDE.md).

## 2. Environment variables (Vercel)

Set in **Vercel → Project → Settings → Environment Variables**. `NEXT_PUBLIC_*` vars are baked in at **build time**, so set them before your first deploy and re-deploy if you change them later. Set for both **Production** and **Preview** if you want preview deployments to work against the same project.

| Var | Required | Where to get it |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase → Project Settings → API (keep secret — server-only, bypasses RLS) |
| `OPENAI_API_KEY` | Yes | OpenAI Platform — single key for both generation (`lib/ai/client.ts`) and embeddings (`lib/ai/embeddings.ts`) |
| `AI_MODEL` | No | Defaults to `gpt-4.1-2025-04-14`. Keep it a dated version, not the alias `gpt-4.1`, which can change |
| `ADVISOR_SIMILARITY_THRESHOLD` | No | Defaults to `0.3` |
| `CRON_SECRET` | Recommended | Any random string you generate — see below |

## 3. Vercel Cron (daily forecast ingestion)

Already configured in `vercel.json`:

```json
{
  "crons": [
    { "path": "/api/ingest/forecast", "schedule": "0 3 * * *" }
  ]
}
```

Runs daily at 03:00 UTC. This is picked up automatically on deploy — no separate setup, but note:

- Vercel Cron requires at least the **Hobby** plan (Hobby allows daily-or-less-frequent crons, which this is).
- Once `CRON_SECRET` is set as a project env var, Vercel automatically sends `Authorization: Bearer <CRON_SECRET>` on cron-triggered requests, and `app/api/ingest/forecast` will reject any request without it — this stops the public internet from triggering paid AI calls by hitting the route URL directly. Set it before relying on the cron in production.
- `maxDuration = 300` is set on the route (5 minutes) — should be enough for the full woreda loop but watch Vercel's function logs after the first real run if the region count is large.
- If a run updates fewer than 80 of the 100 woredas, the "Check the daily run" workflow on GitHub fails at about 05:10 UTC and GitHub emails the owner. Its log names the cause, for example `billing (100)` when the OpenAI credits have run out.
- Keep the production OpenAI key only in Vercel. `.env.local` holds a separate testing key, with its own monthly hard spend limit set in the OpenAI dashboard.
- To test it manually: `curl -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/ingest/forecast`

## 4. Deploy commands

Vercel CLI, no GitHub connection required:

```bash
npm install -g vercel
vercel link                # first time only — creates/links the Vercel project
vercel --prod               # builds and deploys to production
```

If you'd rather deploy on every push (recommended once you're past the demo stage): push this repo to GitHub, then **Vercel → Add New Project → import the GitHub repo** — Vercel then auto-deploys on push to your default branch and builds preview deployments for PRs. `vercel.json`'s cron config is picked up the same way either path.

## 5. Post-deploy smoke test

1. Visit `/` — landing page loads, language toggle works.
2. Visit `/dashboard` — map renders (empty choropleth is fine before you've seeded any hazard data).
3. Sign in at `/login` with your admin email, confirm the magic link redirect lands back on the app (not a Supabase error page — this is the auth URL config check).
4. `/admin/hazards` loads and lets you submit a manual hazard entry.
5. Manually trigger the cron route once (see curl command above) and check Vercel's function logs for a 200 with `processed: N`.
6. Run `npm run seed:demo` against production env vars — see `docs/demo-script.md`.

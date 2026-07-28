# 3-minute demo walkthrough (grant reviewer)

Prep once, before the call: run `npm run seed:demo` against the production database (see below), and be signed in as an admin in the browser you'll be screen-sharing from. Have `/` open in the tab.

## Prep

```bash
npm run seed:demo
```

This seeds:

- A **flood warning** on 3 Shabelle-basin woredas, each with an AWD/cholera risk (1-3 weeks out) and a malaria risk (4-7 weeks out), both citing real impact-rule codes (FL-01, FL-02).
- A **drought warning** on 4 southern woredas (Liben/Afder/Dollo/Dawa zones), each with a SAM/MAM admissions risk (5-11 weeks out) and an unsafe-water AWD risk (3-7 weeks out), citing DR-01/DR-02.
- One **already-approved advisory** (WhatsApp/radio/memo, Somali + English) for the first flood woreda, written by the real advisory generator — not canned copy.

If the auto-detected woredas aren't the ones you want, re-run with `--flood="Name1,Name2,Name3" --drought="Name1,Name2,Name3,Name4"` (exact `name_en` values from your `regions` table).

## Script (~3:00)

**0:00 – 0:20 | Landing page (`/`)**
> "Degdeg turns open climate forecasts into anticipated health impacts and plain-language advisories for the Somali Region — before an outbreak starts, not after. It's built on the SHIFA platform's grounding principle: every prediction here traces back to a cited source, never a black-box guess."

Scroll past the hero once, point at the "for health officers / DRM / communities" framing.

**0:20 – 1:00 | Dashboard map (`/dashboard`)**
> "This is the live public dashboard. Right now you can see a flood warning across three woredas in the Shabelle basin" — *point at the orange/red cluster* — "and a drought warning across four woredas in the south" — *point at the other cluster*. "Color is hazard level; this updates daily from an automated forecast-ingestion pipeline — no one is hand-typing these."

**1:00 – 1:45 | Region detail (click one flood woreda)**
> "Clicking a woreda opens what a health officer actually sees." *Point at each section as you say it:*
> - "Current hazard level, with the AI's own confidence and its reasoning — not a hidden score."
> - "The 14-day rainfall forecast that reasoning is based on." *(sparkline)*
> - "And here's the part that matters for credibility: anticipated health risks. AWD/cholera in the first few weeks, malaria a few weeks after that — each one cites a specific rule code" *(point at "FL-01" / "FL-02")* "from our published impact-rules table. The model can't invent a disease that isn't in that table, and it can't put a risk outside the rule's lead-time window — that's enforced in code, not just prompted."

**1:45 – 2:30 | Advisories (`/advisories`)**
> "Once risks are confirmed, one AI call drafts the actual message a health officer sends — three formats, two languages, from the same facts you just saw." *Select the flood woreda, switch the format tabs (WhatsApp → radio → memo), toggle the language pill Somali ↔ English.* "This one's already approved — see the badge — which in the real workflow requires a named health officer or admin to sign off before it goes out. Nothing publishes itself."

Optionally click "View public page" to show `/a/[id]` — the shareable link a health officer could actually forward.

**2:30 – 3:00 | Close**
> "Everything you just saw — every AI call, every validation pass or failure — is logged for audit. Low-confidence or emergency-level outputs are held back from the public view until a human confirms them. And if a health worker asks the chat advisor a dosing question instead, it refuses and redirects to SCIP rather than guessing. That's the whole thesis: AI does the pattern-matching at scale, humans stay the final gate before anything reaches the public or a health facility."

Point to `/about/methodology` if there's time/interest for a technical reviewer to dig in after the call.

## If something looks empty

- Empty map / "not configured": env vars aren't set on this deployment — check `docs/deploy.md` §2.
- Map loads but no colored woredas: `npm run seed:demo` hasn't been run against this database yet, or `seed:regions` was never run at all (regions table empty).
- Advisories page has no approved batch: the sample-advisory step in `seed:demo` was skipped (needs `OPENAI_API_KEY`) — check the script's console output from your last run, fix the env var, and re-run `npm run seed:demo`.

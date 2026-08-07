# Verification Readiness — Section E/F

### What exists now, and why it's empty

`health_outcomes` (`supabase/migrations/20260807090000_health_outcomes.sql`) is the container for real-world ground truth — case/admission/death counts, or a confirmed threshold like an outbreak declaration or IPC phase, for a region + disease + reporting period. It's the missing half of forecast verification: `hazard_states`/`health_risks` already preserve full forecast history (nothing is ever overwritten), but until now there was nowhere to record what actually happened, so a forecast could never be checked against reality.

**The table is empty on launch, and staying empty for months is the expected, honest state** — not a bug, not a sign the feature is broken. No row is ever backfilled, inferred, or generated; every row traces to a named `data_source` and a named `entered_by` staff member, entered through `/admin/outcomes` (single-row form or CSV paste). This document exists so that filling it isn't guesswork later, and so it can be handed to the Somali Regional Health Bureau as the concrete ask behind a data-sharing conversation.

### What Section F (model-performance metrics) needs before it can exist

Section F — total alerts, true/false positive rates, lead time accuracy, calibration by disease/woreda/season — is **structurally blocked on this table having real data in it**, not on any remaining engineering work. Computing an accuracy number from zero, or from a handful of, outcome rows would be actively misleading (a single lucky or unlucky woreda-week would read as "the model works" or "the model is broken"). No metric should be built or published until:

- Enough forecast-outcome pairs exist per disease to say something statistically meaningful — the actual minimum sample size is an epidemiological/M&E judgment call, not an engineering one, and should be set with input from whoever eventually reviews these numbers for the regional health bureau or a funder, not guessed at here.
- Those pairs span more than one season/onset cycle, so a metric isn't just describing one flood or one drought.
- Ideally, pairs exist across multiple woredas, so a systematic bias in one place (e.g. a woreda with unusually good or bad reporting) doesn't get mistaken for a property of the forecasting model itself.

Until then, `/admin/outcomes` and the methodology page say exactly this and nothing more — no accuracy percentage, no "forecast was correct" indicator, anywhere.

### The realistic source: PHEM weekly reports

`docs/impact-rules-v1.md`'s own "Notes for v2" already flagged this: *"Calibrate lead times against regional surveillance data (PHEM weekly reports) once a data-sharing agreement exists — this calibration is itself a fundable research output."* Section E is the storage side of exactly that plan. What would actually be needed:

- **Source**: Ethiopia's Public Health Emergency Management (PHEM) system, run through the Somali Regional Health Bureau's surveillance/EOC unit (see the *National PHEM Guideline, 2nd edition (2023)* and the *Handbook for Public Health Emergency Operations Center Operations and Management*, both already in this project's reference corpus). PHEM is the system that would already be collecting AWD/cholera, measles, malaria, and SAM/MAM admission counts at woreda level on a routine basis — it is not something Degdeg would need to stand up, only get access to.
- **Format, realistically**: PDF or Excel weekly/monthly bulletins, not an API and not a clean per-woreda machine-readable feed. This is exactly why `/admin/outcomes` was built as a manual-entry-first tool (single form + CSV paste), not an ingestion pipeline — someone reads a PHEM bulletin and types or pastes the relevant rows in. A `source_reference` (the bulletin's title/date/page) is required on every row precisely so this remains auditable back to the original document, the same way `impact_rules.evidence_ref` and the advisor's inline citations work elsewhere in this app.
- **Frequency**: weekly is PHEM's standard cadence for routine disease surveillance (hence `health_outcomes.period_start`/`period_end` being a date range rather than a single date — a woreda-week is the natural unit). Outbreak-specific and IPC-phase reporting follow their own separate, less regular cadences, which is why `confirmed`/`confirmation_basis` are independent nullable fields rather than tied to the same period granularity as counts.
- **What agreement is needed**: a formal data-sharing arrangement or MOU with the Regional Health Bureau's PHEM/surveillance unit — the same relationship implied by the existing "once a data-sharing agreement exists" line in the impact-rules doc. In practice this likely means: (1) identifying the regional PHEM focal person or M&E officer, (2) agreeing on what's shareable (aggregate woreda-level counts are far less sensitive than any individual-level data, and `health_outcomes` is deliberately shaped to only ever hold aggregates), and (3) agreeing on a delivery mechanism — even "someone emails a weekly PDF" is sufficient given the manual-entry path already exists.
- **What Degdeg needs on its side**: a designated person (a health officer, or a dedicated data-entry role) who receives each PHEM bulletin and transcribes the relevant rows via `/admin/outcomes`, either row-by-row or via the CSV paste import for a whole week's woredas at once. No new engineering is required to start doing this today, once a bulletin is in hand.

### Where this connects to Section M (DHIS2)

If PHEM data is ever available through DHIS2 (Ethiopia's national health information system) rather than PDF bulletins, that would be the automated path this table is designed to eventually accept instead of manual entry — but that depends on DHIS2 API access from the regional health bureau, which is a separate, currently-unstarted readiness question (see the Section M status: no abstraction exists yet, and access itself is the harder blocker, not the code). Manual entry is the correct starting point regardless of whether DHIS2 access ever materializes — it works today, with zero dependencies on an external system integration that may or may not happen.

### Summary: what's actually blocking this table from filling up

Not code. Not this repository. The blocker is a real-world data-sharing relationship with the Somali Regional Health Bureau's PHEM/surveillance function. This document is the concrete list of what that conversation needs to produce.

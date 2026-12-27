# Degdeg — Impact Rules v1 + AI-Native Architecture Revision
### Companion to `docs/blueprint.md` — save this file as `docs/impact-rules-v1.md`

---

## Part A — Architecture revision: one product, AI at the core

Decision (Max, July 2026): Degdeg is **one unified AI-native product**. The AI is not a chat add-on beside a deterministic dashboard — it is the engine at every stage of the pipeline. API-heavy is acceptable.

### The AI pipeline (replaces the old "rules engine + separate AI" split)

```
 raw signals (Open-Meteo, ICPAC/FEWS NET text, manual flags)
        │
        ▼
 [AI Stage 1 — INTERPRET]  LLM reads raw forecast data + bulletin text
        │                  → structured hazard assessment per woreda (JSON)
        ▼
 [AI Stage 2 — ANTICIPATE] LLM reasons over hazard assessment + THIS RULES TABLE
        │                  → health risks with lead times, citing rule IDs (JSON)
        ▼
 [AI Stage 3 — ADVISE]     LLM writes Somali + English advisories, checklists,
        │                  answers protocol questions (RAG over rules + WHO docs)
        ▼
 human approval → publish
```

### How we keep grant-reviewer credibility in a fully AI pipeline

The old blueprint made risk classification pure code. In the AI-native version, the same auditability comes from four constraints instead:

1. **Grounding, not freestyling.** Stages 2–3 must cite rule IDs from this table (and protocol sections from the RAG corpus) in every output. An output with no rule citation is rejected by the API route and retried.
2. **Structured output validation.** Every AI stage returns JSON validated with zod against a strict schema (hazard levels only from the enum, lead times only within the rule's range). Invalid → retry → escalate to human review queue.
3. **Confidence + human-in-the-loop.** Each assessment carries a model confidence field; `low` confidence or `emergency` level always requires human confirmation before display, and all advisories require approval before publishing.
4. **Full logging.** Every prompt/response stored in `ai_logs` — the audit trail IS the methodology annex for funders.

Net effect: you get to honestly write "AI-powered end-to-end" in grant applications AND "grounded, cited, validated, human-supervised" in the methodology section. Both are true.

---

## Part B — Impact Rules v1 (the medical core)

These 15 rules encode the climate→health causal pathways for the Somali Region. They are the AI's primary knowledge base in Stage 2. Format: each rule = trigger condition → health outcome, lead time, pathway (the rationale the AI must echo), anticipatory actions, evidence anchor.

Lead times are from hazard onset/threshold, expressed in weeks. `[min–max]`.

### FLOOD RULES (Shabelle / Fafan / Genale basins, flash floods region-wide)

| ID | Trigger condition | Health outcome | Lead time | Pathway | Anticipatory actions | Evidence anchor |
|---|---|---|---|---|---|---|
| FL-01 | Flood level ≥ warning (riverine or flash) | AWD / cholera outbreak risk | 1–4 wks | Flooding contaminates shallow wells and berkads with fecal matter; latrine overflow; population concentrates around few safe sources | Pre-position ORS, Ringer's lactate, chlorine tabs/HTH; activate CTC/CTU readiness; water quality surveillance at affected water points; hygiene promotion in Somali | WHO Technical Note: Communicable diseases following natural disasters; WHO cholera outbreak response guidelines |
| FL-02 | Flood level ≥ warning | Malaria upsurge | 4–8 wks | Receding floodwater creates standing-water Anopheles breeding sites; region has unstable transmission → low immunity, epidemic potential | LLIN gap assessment and distribution; RDT + ACT stock check at health posts; larval source management where feasible; sentinel surveillance | WHO malaria epidemic field guides; post-flood malaria literature (Horn of Africa) |
| FL-03 | Flood ≥ warning AND displacement reported/expected | Measles outbreak risk | 2–6 wks | Displacement into crowded sites + baseline coverage gaps → transmission; malnourished children at high CFR | Verify coverage data in affected woredas; cold chain check; SIA/reactive campaign readiness; vitamin A stock | WHO measles outbreak guide; Sphere health standards |
| FL-04 | Flood ≥ warning | Enteric fevers & hepatitis E | 2–8 wks | Same fecal-oral amplification as FL-01; hep E severe in pregnancy — flag ANC caseload | Safe water for pregnant women prioritized; clinician alert for jaundice clusters; lab specimen transport plan | WHO hepatitis E outbreak guidance |
| FL-05 | Flood onset (any level ≥ watch with inundation) | Wound infections, skin disease, snakebite, leptospirosis | 0–2 wks | Direct floodwater contact, debris injuries, displaced snakes; earliest wave of morbidity | Tetanus vaccine/immunoglobulin stock; antivenom availability mapping; wound care supplies to frontline posts | WHO flooding technical notes |
| FL-06 | Flood ≥ warning on facility catchment | Health service disruption; interrupted chronic care (TB/HIV/ANC/EPI) | 0–1 wk | Facilities flooded/unreachable; cold chain and drug supply cut; defaulting begins immediately | Map at-risk facilities; mobile team activation plan; buffer stock of TB/ART/ANC commodities; patient tracing lists | Sphere; national EPRP guidance |

### DROUGHT RULES

| ID | Trigger condition | Health outcome | Lead time | Pathway | Anticipatory actions | Evidence anchor |
|---|---|---|---|---|---|---|
| DR-01 | Drought ≥ warning sustained ≥ 2 dekads (or failed/poor seasonal forecast) | SAM/MAM admissions surge | 4–12 wks | Food insecurity + milk deficit → child wasting; admissions lag household stress by 1–3 months | CMAM/IMAM scale-up plan; RUTF/RUSF pipeline check; MUAC mass screening; OTP/SC capacity review | Ethiopia IMAM protocol; IPC/FEWS NET analyses |
| DR-02 | Drought ≥ warning | AWD from unsafe water | 2–8 wks | Water scarcity forces use of unprotected sources; crowding at remaining points; hygiene water rationed below 7.5 L/p/d | Water trucking triggers; chlorination at berkads/collection points; household water treatment distribution | WHO drought & health; Sphere WASH |
| DR-03 | Drought ≥ warning AND pastoral migration observed | Measles + epidemic-prone disease importation | 4–12 wks | Migration mixes populations, concentrates children at water points and IDP sites; coverage gaps meet crowding | Cross-woreda surveillance alert; campaign readiness in receiving woredas; EPI outreach to mobile communities | WHO measles guide; pastoralist health literature |
| DR-04 | Drought ≥ warning (livestock body condition declining / excess livestock deaths) | Child malnutrition via milk-deficit pathway | 8–16 wks | Pastoralist child nutrition depends on milk; herd loss → protein/energy gap months before market food access fails | IYCF-E counselling; targeted supplementary feeding for under-2s in pastoral kebeles; coordinate with livestock interventions (the earlier destocking happens, the later this rule fires) | Somali Region nutrition causal analyses; FSNAU-type frameworks |
| DR-05 | Drought ≥ warning | Scabies, trachoma, hygiene-related skin/eye disease | 4–12 wks | Washing water sacrificed first when rationing; crowding in settlements | Soap distribution with water response; azithromycin/ treatment stock for trachoma-endemic woredas; case management training refresh | WHO NTD guidance; Sphere |
| DR-06 | Drought ≥ emergency (or IPC 4+ projection) | Excess under-5 and maternal mortality; disease-malnutrition death spiral | 8–20 wks | Wasting × infection interaction multiplies CFR for measles/AWD/malaria; famine-pattern mortality | Escalate to regional EOC; integrate health+nutrition+WASH response; mortality surveillance (CMR/U5MR); anticipatory resource pre-positioning at zone level | IPC famine review literature; Somalia 2011/2017 lessons |
| DR-07 | Drought with heatwave days (forecast max temp anomaly) | Heat illness, dehydration in under-5s, elderly, pregnant women | 0–2 wks | Direct heat stress amplified by water scarcity | Public advisories (Somali radio/WhatsApp); ORS at health posts; adjust outreach/vaccination session timing | WHO heat-health guidance |

### CROSS-CUTTING RULES

| ID | Trigger condition | Health outcome | Lead time | Pathway | Anticipatory actions | Evidence anchor |
|---|---|---|---|---|---|---|
| XC-01 | Any hazard ≥ warning AND displacement into sites/host communities | Communicable disease amplification + protection-linked health needs | 2–8 wks | Crowding, WASH gaps, service overload at receiving sites | Rapid health needs assessment trigger; site health service minimum package; disease surveillance (EWARS-style weekly reporting) activation | Sphere; WHO EWARS |
| XC-02 | Any hazard ≥ warning | Mental health & psychosocial burden; disruption of chronic NCD/TB/HIV care | 0–ongoing | Loss, displacement and livelihood shock; treatment interruption risk rises with access barriers | mhGAP-trained staff mapping; buffer stocks and multi-month dispensing for chronic patients; defaulter tracing | WHO mhGAP-HIG; WHO NCDs in emergencies |

### How the trigger conditions are checked (from 27 December 2026)

Code decides whether a rule applies, before the AI sees it (`lib/ai/ruleTriggers.ts`). A rule that doesn't apply can't be cited.

| Condition | Rules | How it is decided |
|---|---|---|
| Hazard and minimum level | all 15 | Compared with the assessment |
| Sustained for 2 dekads | DR-01 | The two latest ICPAC CDI dekads are both at warning or alert. Readings count for up to 100 days. If a dekad is missing the answer is "unknown" and the rule can't be cited. The "failed/poor seasonal forecast" alternative is not checked, because Degdeg has no seasonal forecast. |
| Displacement | FL-03, XC-01 | Assumed |
| Migration | DR-03 | Assumed |
| Livestock stress | DR-04 | Assumed |
| Facility in the catchment | FL-06 | Assumed |
| Inundation | FL-05 | Assumed |
| Heatwave | DR-07 | Assumed. Degdeg has forecast temperatures but no normal values to compare them with. |

"Assumed" means Degdeg has no data on it. It is stored with the health risk and shown in the district panel.

Of the 4,434 rule citations made from 1 to 27 December 2026, 3,738 (84%) would have failed this check: 3,719 were below the rule's minimum level and 19 were DR-01 without a sustained drought. None had the wrong hazard. Those records are unchanged.

### Notes for v2 (after Health Bureau review)
- Calibrate lead times against regional surveillance data (PHEM weekly reports) once a data-sharing agreement exists — this calibration is itself a fundable research output.
- Add woreda-specific modifiers: cholera-history woredas (shorter FL-01 lead), trachoma-endemic list for DR-05, malaria stratification map for FL-02.
- Each rule should eventually carry a named reviewer (regional health bureau epidemiologist) — governance detail funders love.

---

## Part C — JSON seed (paste-ready for MS3)

```json
[
  {"id":"FL-01","hazard":"flood","condition":{"min_level":"warning"},"outcome":"AWD / cholera outbreak risk","lead_time_weeks":[1,4],"pathway":"Flood contaminates shallow wells and berkads; latrine overflow; crowding at few safe water sources","actions":["Pre-position ORS, Ringer's lactate, chlorine","CTC/CTU readiness","Water quality surveillance","Somali-language hygiene promotion"],"evidence_ref":"WHO Technical Note: Communicable diseases following natural disasters"},
  {"id":"FL-02","hazard":"flood","condition":{"min_level":"warning"},"outcome":"Malaria upsurge","lead_time_weeks":[4,8],"pathway":"Standing water after flood recession creates Anopheles breeding sites; unstable transmission means epidemic potential","actions":["LLIN gap assessment and distribution","RDT and ACT stock check","Larval source management","Sentinel surveillance"],"evidence_ref":"WHO malaria epidemic field guides"},
  {"id":"FL-03","hazard":"flood","condition":{"min_level":"warning","displacement":true},"outcome":"Measles outbreak risk","lead_time_weeks":[2,6],"pathway":"Displacement into crowded sites plus coverage gaps; malnourished children face high CFR","actions":["Verify coverage data","Cold chain check","Reactive campaign readiness","Vitamin A stock"],"evidence_ref":"WHO measles outbreak guide; Sphere"},
  {"id":"FL-04","hazard":"flood","condition":{"min_level":"warning"},"outcome":"Enteric fevers and hepatitis E","lead_time_weeks":[2,8],"pathway":"Fecal-oral amplification; hepatitis E severe in pregnancy","actions":["Prioritize safe water for pregnant women","Clinician alert for jaundice clusters","Lab specimen transport plan"],"evidence_ref":"WHO hepatitis E outbreak guidance"},
  {"id":"FL-05","hazard":"flood","condition":{"min_level":"watch","inundation":true},"outcome":"Wound infections, skin disease, snakebite, leptospirosis","lead_time_weeks":[0,2],"pathway":"Direct floodwater contact, debris injuries, displaced snakes","actions":["Tetanus vaccine and immunoglobulin stock","Antivenom availability mapping","Wound care supplies to frontline posts"],"evidence_ref":"WHO flooding technical notes"},
  {"id":"FL-06","hazard":"flood","condition":{"min_level":"warning","facility_in_catchment":true},"outcome":"Health service disruption; interrupted chronic care","lead_time_weeks":[0,1],"pathway":"Facilities flooded or unreachable; cold chain and supply cut","actions":["Map at-risk facilities","Mobile team activation plan","Buffer stock of TB/ART/ANC commodities","Patient tracing lists"],"evidence_ref":"Sphere; national EPRP guidance"},
  {"id":"DR-01","hazard":"drought","condition":{"min_level":"warning","sustained_dekads":2},"outcome":"SAM/MAM admissions surge","lead_time_weeks":[4,12],"pathway":"Food insecurity and milk deficit drive child wasting; admissions lag household stress by 1-3 months","actions":["CMAM scale-up plan","RUTF/RUSF pipeline check","MUAC mass screening","OTP/SC capacity review"],"evidence_ref":"Ethiopia IMAM protocol; IPC analyses"},
  {"id":"DR-02","hazard":"drought","condition":{"min_level":"warning"},"outcome":"AWD from unsafe water","lead_time_weeks":[2,8],"pathway":"Scarcity forces unprotected sources; crowding at remaining points; hygiene water rationed","actions":["Water trucking triggers","Chlorination at berkads","Household water treatment distribution"],"evidence_ref":"WHO drought and health; Sphere WASH"},
  {"id":"DR-03","hazard":"drought","condition":{"min_level":"warning","migration":true},"outcome":"Measles and epidemic-prone disease importation","lead_time_weeks":[4,12],"pathway":"Migration mixes populations and concentrates children at water points and IDP sites","actions":["Cross-woreda surveillance alert","Campaign readiness in receiving woredas","EPI outreach to mobile communities"],"evidence_ref":"WHO measles guide"},
  {"id":"DR-04","hazard":"drought","condition":{"min_level":"warning","livestock_stress":true},"outcome":"Child malnutrition via milk-deficit pathway","lead_time_weeks":[8,16],"pathway":"Pastoralist child nutrition depends on milk; herd loss creates protein-energy gap before market food access fails","actions":["IYCF-E counselling","Targeted supplementary feeding for under-2s in pastoral kebeles","Coordinate with livestock interventions"],"evidence_ref":"Somali Region nutrition causal analyses"},
  {"id":"DR-05","hazard":"drought","condition":{"min_level":"warning"},"outcome":"Scabies, trachoma, hygiene-related disease","lead_time_weeks":[4,12],"pathway":"Washing water sacrificed first under rationing; crowding in settlements","actions":["Soap distribution with water response","Trachoma treatment stock in endemic woredas","Case management training refresh"],"evidence_ref":"WHO NTD guidance; Sphere"},
  {"id":"DR-06","hazard":"drought","condition":{"min_level":"emergency"},"outcome":"Excess under-5 and maternal mortality; disease-malnutrition spiral","lead_time_weeks":[8,20],"pathway":"Wasting-infection interaction multiplies case fatality; famine-pattern mortality","actions":["Escalate to regional EOC","Integrated health-nutrition-WASH response","Mortality surveillance","Zone-level pre-positioning"],"evidence_ref":"IPC famine review literature; 2011/2017 Horn lessons"},
  {"id":"DR-07","hazard":"drought","condition":{"min_level":"warning","heatwave":true},"outcome":"Heat illness and dehydration in vulnerable groups","lead_time_weeks":[0,2],"pathway":"Direct heat stress amplified by water scarcity","actions":["Somali-language public advisories","ORS at health posts","Adjust outreach session timing"],"evidence_ref":"WHO heat-health guidance"},
  {"id":"XC-01","hazard":"any","condition":{"min_level":"warning","displacement":true},"outcome":"Communicable disease amplification in displacement sites","lead_time_weeks":[2,8],"pathway":"Crowding, WASH gaps, service overload at receiving sites","actions":["Rapid health needs assessment","Site minimum health service package","Weekly EWARS-style surveillance activation"],"evidence_ref":"Sphere; WHO EWARS"},
  {"id":"XC-02","hazard":"any","condition":{"min_level":"warning"},"outcome":"MHPSS burden; chronic care disruption","lead_time_weeks":[0,52],"pathway":"Loss and livelihood shock; treatment interruption risk rises with access barriers","actions":["mhGAP-trained staff mapping","Multi-month dispensing for chronic patients","Defaulter tracing"],"evidence_ref":"WHO mhGAP-HIG"}
]
```

---

## Part D — Revised MS3 prompt (AI-native version — replaces the blueprint's MS3)

Paste this into Claude Code instead of the original MS3:

```
Read CLAUDE.md and docs/impact-rules-v1.md. Build the AI-native risk pipeline:

1. lib/data-sources/openMeteo.ts — for each woreda centroid in regions, fetch the 14-day precipitation + temperature forecast from the free Open-Meteo API; store raw response in hazard_states.raw_data.

2. lib/ai/interpret.ts (AI Stage 1) — server-side function that sends the raw forecast summary (plus any manual bulletin text from the admin panel) to the LLM and returns a structured hazard assessment per woreda: { hazard: 'drought'|'flood', level: 'low'|'watch'|'warning'|'emergency', confidence: 'low'|'medium'|'high', reasoning: string }. Validate with zod; on invalid output retry once, then insert into a review_queue table instead of hazard_states.

3. lib/ai/anticipate.ts (AI Stage 2) — sends the hazard assessment PLUS the full impact rules JSON (seed it into impact_rules from Part C of docs/impact-rules-v1.md) to the LLM. It must return health_risks rows as JSON where every row cites at least one rule id and its lead-time window falls inside that rule's range. Zod-validate; reject and retry any row with no rule citation or an out-of-range window; escalate repeated failures to review_queue.

4. Wire both stages into app/api/ingest/forecast/route.ts on a daily Vercel Cron. Rows with level 'warning' or 'emergency' get needs_review=true, whatever the confidence, and are excluded from public display until confirmed in the admin panel.

5. Log every AI call (prompt, model, raw response, validation result) to ai_logs.

6. Write vitest tests for the zod schemas and the citation/range validators (mock the LLM). Cover: FL-01 flood→AWD accepted, a fabricated risk with no rule id rejected, a lead time outside the rule range rejected.
```

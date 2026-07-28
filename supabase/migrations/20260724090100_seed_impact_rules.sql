-- Seed impact_rules with the 15 rules from docs/impact-rules-v1.md Part C.
-- These are the AI's primary knowledge base in Stage 2 (anticipate) — every
-- health_risks row must cite at least one code below.

insert into public.impact_rules (code, hazard, condition, disease, lead_time_weeks, actions, evidence_ref, pathway)
values
  ('FL-01', 'flood', '{"min_level":"warning"}'::jsonb, 'AWD / cholera outbreak risk', int4range(1, 4, '[]'),
   '["Pre-position ORS, Ringer''s lactate, chlorine", "CTC/CTU readiness", "Water quality surveillance", "Somali-language hygiene promotion"]'::jsonb,
   'WHO Technical Note: Communicable diseases following natural disasters',
   'Flood contaminates shallow wells and berkads; latrine overflow; crowding at few safe water sources'),

  ('FL-02', 'flood', '{"min_level":"warning"}'::jsonb, 'Malaria upsurge', int4range(4, 8, '[]'),
   '["LLIN gap assessment and distribution", "RDT and ACT stock check", "Larval source management", "Sentinel surveillance"]'::jsonb,
   'WHO malaria epidemic field guides',
   'Standing water after flood recession creates Anopheles breeding sites; unstable transmission means epidemic potential'),

  ('FL-03', 'flood', '{"min_level":"warning","displacement":true}'::jsonb, 'Measles outbreak risk', int4range(2, 6, '[]'),
   '["Verify coverage data", "Cold chain check", "Reactive campaign readiness", "Vitamin A stock"]'::jsonb,
   'WHO measles outbreak guide; Sphere',
   'Displacement into crowded sites plus coverage gaps; malnourished children face high CFR'),

  ('FL-04', 'flood', '{"min_level":"warning"}'::jsonb, 'Enteric fevers and hepatitis E', int4range(2, 8, '[]'),
   '["Prioritize safe water for pregnant women", "Clinician alert for jaundice clusters", "Lab specimen transport plan"]'::jsonb,
   'WHO hepatitis E outbreak guidance',
   'Fecal-oral amplification; hepatitis E severe in pregnancy'),

  ('FL-05', 'flood', '{"min_level":"watch","inundation":true}'::jsonb, 'Wound infections, skin disease, snakebite, leptospirosis', int4range(0, 2, '[]'),
   '["Tetanus vaccine and immunoglobulin stock", "Antivenom availability mapping", "Wound care supplies to frontline posts"]'::jsonb,
   'WHO flooding technical notes',
   'Direct floodwater contact, debris injuries, displaced snakes'),

  ('FL-06', 'flood', '{"min_level":"warning","facility_in_catchment":true}'::jsonb, 'Health service disruption; interrupted chronic care', int4range(0, 1, '[]'),
   '["Map at-risk facilities", "Mobile team activation plan", "Buffer stock of TB/ART/ANC commodities", "Patient tracing lists"]'::jsonb,
   'Sphere; national EPRP guidance',
   'Facilities flooded or unreachable; cold chain and supply cut'),

  ('DR-01', 'drought', '{"min_level":"warning","sustained_dekads":2}'::jsonb, 'SAM/MAM admissions surge', int4range(4, 12, '[]'),
   '["CMAM scale-up plan", "RUTF/RUSF pipeline check", "MUAC mass screening", "OTP/SC capacity review"]'::jsonb,
   'Ethiopia IMAM protocol; IPC analyses',
   'Food insecurity and milk deficit drive child wasting; admissions lag household stress by 1-3 months'),

  ('DR-02', 'drought', '{"min_level":"warning"}'::jsonb, 'AWD from unsafe water', int4range(2, 8, '[]'),
   '["Water trucking triggers", "Chlorination at berkads", "Household water treatment distribution"]'::jsonb,
   'WHO drought and health; Sphere WASH',
   'Scarcity forces unprotected sources; crowding at remaining points; hygiene water rationed'),

  ('DR-03', 'drought', '{"min_level":"warning","migration":true}'::jsonb, 'Measles and epidemic-prone disease importation', int4range(4, 12, '[]'),
   '["Cross-woreda surveillance alert", "Campaign readiness in receiving woredas", "EPI outreach to mobile communities"]'::jsonb,
   'WHO measles guide',
   'Migration mixes populations and concentrates children at water points and IDP sites'),

  ('DR-04', 'drought', '{"min_level":"warning","livestock_stress":true}'::jsonb, 'Child malnutrition via milk-deficit pathway', int4range(8, 16, '[]'),
   '["IYCF-E counselling", "Targeted supplementary feeding for under-2s in pastoral kebeles", "Coordinate with livestock interventions"]'::jsonb,
   'Somali Region nutrition causal analyses',
   'Pastoralist child nutrition depends on milk; herd loss creates protein-energy gap before market food access fails'),

  ('DR-05', 'drought', '{"min_level":"warning"}'::jsonb, 'Scabies, trachoma, hygiene-related disease', int4range(4, 12, '[]'),
   '["Soap distribution with water response", "Trachoma treatment stock in endemic woredas", "Case management training refresh"]'::jsonb,
   'WHO NTD guidance; Sphere',
   'Washing water sacrificed first under rationing; crowding in settlements'),

  ('DR-06', 'drought', '{"min_level":"emergency"}'::jsonb, 'Excess under-5 and maternal mortality; disease-malnutrition spiral', int4range(8, 20, '[]'),
   '["Escalate to regional EOC", "Integrated health-nutrition-WASH response", "Mortality surveillance", "Zone-level pre-positioning"]'::jsonb,
   'IPC famine review literature; 2011/2017 Horn lessons',
   'Wasting-infection interaction multiplies case fatality; famine-pattern mortality'),

  ('DR-07', 'drought', '{"min_level":"warning","heatwave":true}'::jsonb, 'Heat illness and dehydration in vulnerable groups', int4range(0, 2, '[]'),
   '["Somali-language public advisories", "ORS at health posts", "Adjust outreach session timing"]'::jsonb,
   'WHO heat-health guidance',
   'Direct heat stress amplified by water scarcity'),

  ('XC-01', 'any', '{"min_level":"warning","displacement":true}'::jsonb, 'Communicable disease amplification in displacement sites', int4range(2, 8, '[]'),
   '["Rapid health needs assessment", "Site minimum health service package", "Weekly EWARS-style surveillance activation"]'::jsonb,
   'Sphere; WHO EWARS',
   'Crowding, WASH gaps, service overload at receiving sites'),

  ('XC-02', 'any', '{"min_level":"warning"}'::jsonb, 'MHPSS burden; chronic care disruption', int4range(0, 52, '[]'),
   '["mhGAP-trained staff mapping", "Multi-month dispensing for chronic patients", "Defaulter tracing"]'::jsonb,
   'WHO mhGAP-HIG',
   'Loss and livelihood shock; treatment interruption risk rises with access barriers');

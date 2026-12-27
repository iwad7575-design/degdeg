-- The first four "Prepare" checklists. The wording, both languages, is the
-- version the named reviewer approved. bureau_reviewed_at stays empty: the
-- Regional Health Bureau has not reviewed them.

insert into public.readiness_checklists
  (rule_code, hazard, title_so, title_en, steps, reviewed_by_name, reviewed_at, version)
values
  (
    'DR-01', 'drought', 'Nafaqo-darrada carruurta iyo hooyooyinka', 'Child and maternal malnutrition',
    '[
      {"en": "Count RUTF and RUSF stock at treatment sites. Compare it with expected use over the next 3 months.", "so": "Tiri RUTF iyo RUSF ee yaalla goobaha daaweynta. Barbar dhig inta la filayo in la isticmaalo 3-da bilood ee soo socda."},
      {"en": "List the OTP and SC sites that are open, their trained staff and SC beds. Note the gaps.", "so": "Qor goobaha OTP iyo SC ee furan, shaqaalaha tababaran, iyo sariiraha SC. Xus waxa ka dhiman."},
      {"en": "Check that each health post has MUAC tapes and a date for the next screening round. Include MUAC screening of pregnant and breastfeeding women.", "so": "Hubi in xarun caafimaad kasta (health post) ay haysato cajaladaha MUAC iyo taariikhda baaritaanka xiga. Ku dar baaritaanka MUAC ee haweenka uurka leh iyo kuwa naaska nuujiya."},
      {"en": "Agree who approves CMAM scale-up if drought reaches Warning.", "so": "Ku heshiiya cidda ansixinaysa ballaarinta CMAM haddii abaartu gaarto “Digniin Sare”."}
    ]',
    'Dr. Mahmud Ahmed Mohammed, MD, MPH', '2026-12-27', 1
  ),
  (
    'DR-02', 'drought', 'Shuban biyoodka (AWD) ee ka yimaada biyaha aan nadiifka ahayn', 'Diarrhoea (AWD) from unsafe water',
    '[
      {"en": "List the water points and berkads most likely to run dry.", "so": "Qor ilaha biyaha iyo berkadaha ay u badan tahay inay gudhaan."},
      {"en": "Check the stock and expiry dates of ORS and zinc, chlorine and household water treatment.", "so": "Hubi kaydka iyo taariikhda dhicitaanka ee ORS iyo zinc, kloriinta iyo daawada biyaha guryaha lagu nadiifiyo."},
      {"en": "Check that water quality test kits are available and working.", "so": "Hubi in qalabka lagu baaro tayada biyaha la hayo oo uu shaqaynayo."},
      {"en": "Agree with the water office when water trucking would start and who requests it.", "so": "Kula heshiiya xafiiska biyaha goorta biyo-dhaamintu bilaabmayso iyo cidda codsanaysa."}
    ]',
    'Dr. Mahmud Ahmed Mohammed, MD, MPH', '2026-12-27', 1
  ),
  (
    'FL-01', 'flood', 'Daacuunka iyo shuban biyoodka (AWD)', 'Cholera and diarrhoea (AWD)',
    '[
      {"en": "Check the stock and expiry dates of ORS and zinc, Ringer''s lactate and chlorine.", "so": "Hubi kaydka iyo taariikhda dhicitaanka ee ORS iyo zinc, Ringer''s lactate iyo kloriinta."},
      {"en": "Check cholera rapid tests and Cary-Blair transport media for confirming the first cases.", "so": "Hubi baaritaannada degdegga ah ee daacuunka iyo Cary-Blair-ka lagu qaado muunadaha, si loo xaqiijiyo kiisaska ugu horreeya."},
      {"en": "Name the CTC or CTU site and the person in charge. Check that the site would not flood.", "so": "Magacaw goobta CTC ama CTU iyo qofka mas''uulka ka ah. Hubi in goobtu aanay daad geli karin."},
      {"en": "Map the shallow wells, berkads and latrines that could flood.", "so": "Khariidadee ceelasha gacmeed, berkadaha iyo musqulaha uu daadku geli karo."},
      {"en": "Prepare hygiene messages in Somali for radio and WhatsApp.", "so": "Diyaari fariimo nadaafadeed oo af Soomaali ah oo loogu talagalay raadiyaha iyo WhatsApp."}
    ]',
    'Dr. Mahmud Ahmed Mohammed, MD, MPH', '2026-12-27', 1
  ),
  (
    'FL-06', 'flood', 'Adeegyada caafimaadka oo daad go''doomiyo', 'Health services cut off by flooding',
    '[
      {"en": "List the health facilities and access roads that could flood or be cut off.", "so": "Qor xarumaha caafimaadka iyo waddooyinka uu daadku geli karo ama goyn karo."},
      {"en": "Check the buffer stock of TB, ART and ANC supplies at those facilities.", "so": "Hubi kaydka dheeraadka ah ee daawooyinka TB-da, ART iyo agabka ANC ee xarumahaas."},
      {"en": "Choose a safe place to move vaccines, medicines and records, and check transport.", "so": "Dooro meel ammaan ah oo loo raro tallaallada, daawooyinka iyo diiwaannada, hubina gaadiidka."},
      {"en": "Update contact lists for patients on TB or HIV treatment and in antenatal care. Keep the lists confidential.", "so": "Cusboonaysii liiska xiriirka bukaannada qaata daawada TB-da ama HIV-ga iyo hooyooyinka uurka leh. Liiska sir ahaan u hay."}
    ]',
    'Dr. Mahmud Ahmed Mohammed, MD, MPH', '2026-12-27', 1
  );

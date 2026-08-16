import type { Language } from "./dictionaries";

export type MethodologyContent = {
  title: string;
  intro: string[];
  frameworkMapTitle: string;
  frameworkMapIntro: string;
  /** href may be a same-page anchor ("#levels") or a /frameworks#<id> deep link -- whichever is where the fuller detail actually lives. */
  frameworkMapRows: { capability: string; frameworkElement: string; href: string }[];
  sections: { id?: string; heading: string; body: string[] }[];
  frameworksCtaLabel: string;
};

const so: MethodologyContent = {
  title: "Habraaca Farsamada",
  intro: [
    "Boggan wuxuu si faahfaahsan u sharxayaa sida Degdeg u shaqeeyo — gaar ahaan, sida uu AI-ga muhiimka ah ugu jiro dhammaan marxaladaha, laakiin loo dhisay hab la xakameyn karo oo la baari karo. Waxaa loogu talagalay dib-u-eegis maalgelin, xisaabtan, iyo iskaashi.",
    "Degdeg waxaa soo saaray AI Innovation Lab-ka ku hoos jira Machadka Cilmi-baarista Armauer Hansen (AHRI), oo ah machadka qaranka ee cilmi-baarista biomedical-ka ee Itoobiya — xeerarka xisaabtanka ee hoos ku xusan waxay khuseeyaan iyadoon loo eegin xiriirkaas, oo sheegasho kasta oo boggan ku qoran waa in ay ka adkaataa akhris shaki leh oo madax-bannaan.",
    "Falsafadda nidaamku waa mid fudud: AI wuu qori karaa qoraal, wuuna soo jeedin karaa qiimeyn — laakiin marnaba kaligiis ma go'aamiyo waxa la sheegayo bukaanka ama bulshada, iyadoon la xaqiijin ilo la baari karo iyo hordhac bini'aadam.",
  ],
  frameworkMapTitle: "Khariidada Qaab-dhismeedyada",
  frameworkMapIntro:
    "Dulmar degdeg ah oo ku xiraya awoodaha ugu waaweyn ee Degdeg qaybta qaab-dhismeedka caalamiga ah ee ay ka soo jeedaan — eeg Qaab-dhismeedyada & Heerarka si aad u hesho faahfaahin dheeraad ah.",
  frameworkMapRows: [
    {
      capability: "Heerarka khatarta/caafimaadka (hooseysa/digniin/digniin sare/xaalad degdeg ah)",
      frameworkElement: "Kala-soocidda cagaar/jaale/guduud ee la jaanqaadi karo WHO",
      href: "#levels",
    },
    {
      capability: "Lakabka Tallaabooyinka La Talinayo",
      frameworkElement: "Module-ka Tababarka WHO 5 — isku-xirka saadaasha iyo tallaabooyinka falcelinta",
      href: "/frameworks#who-training-module-5",
    },
    {
      capability: "Taariikhda Nolosha Digniinta (la abuuray → la aqoonsaday → tallaabo la qaaday → natiijo)",
      frameworkElement: "EW4All Qaybta 4 — diyaargarow & falcelin",
      href: "/frameworks#ew4all",
    },
    {
      capability: "Ogeysiisyada (WhatsApp/raadiye/warqad, Af-Soomaali + Ingiriisi)",
      frameworkElement: "EW4All Qaybta 3 — faafinta digniinta",
      href: "/frameworks#ew4all",
    },
    {
      capability: "Marxaladda 2aad (Filasho) — u-rogitaanka khatarta una saameynta caafimaad",
      frameworkElement: "Saadaynta WMO ee ku salaysan saameynta (impact-based)",
      href: "/frameworks#wmo-impact-based",
    },
    {
      capability: "Kaydka Natiijooyinka (health_outcomes, xaqiijinta saadaasha)",
      frameworkElement: "Module-ka Tababarka WHO 5 — xaqiijinta hore-loo-arko (prospective validation)",
      href: "/frameworks#who-training-module-5",
    },
  ],
  sections: [
    {
      heading: "Afarta Marxaladood",
      body: [
        "1. Fasirid — Marxaladan, AI-gu wuxuu akhriyaa xogta saadaasha cimilada ee 14-ka maalmood ee soo socda (Open-Meteo, oo bilaash ah oo lagu heli karo internetka), Tilmaanta Abaarta ee Isku-darka ah (Combined Drought Indicator) ee ICPAC marka la heli karo (eeg hoos), iyo warbixinno gacanta loo geliyay oo ka socda ICPAC, FEWS NET, ama xafiisyada DPPB. Wuxuu soo saaraa laba qiimeyn khatar oo madax-bannaan degmo kasta, mar kasta oo la socodsiiyo — mid abaarta, mid daadka — mid kasta oo leh heerkeeda (hooseysa, digniin, digniin sare, xaalad degdeg ah), kalsoonideeda, sabab si qoran loo sharxay, iyo liiska ilaha xogta ee dhab ahaantii loo isticmaalay. Qiimeynta daadku waxay wataa xaddid adag: ilo xog gaar ah oo daadka la socota (sida heerka biyaha webiyada) wali lama dhisin, sidaas darteed kalsoonida qiimeynta daadku marnaba kama badnaan karto 'hooseysa,' sababteeduna waa inay si cad u sheegto in ay ku salaysan tahay roobka maxalliga ah oo keliya, iyadoo tilmaamaysa tirooyinka gaarka ah ee la isticmaalay. Tilmaanta Abaarta ee ICPAC marnaba lama isticmaalo qiimeynta daadka.",
        "2. Filasho — Qiimeynta khatarta marxaladii hore ayaa lagu darsadaa jadwal ah 15 xeer oo caafimaad-cimilo ah oo horay loo diyaariyay oo ay ku jiraan ilo sida WHO iyo IMAM Itoobiya. Xeerarkani waxay ku xardhan yihiin sida khatarta hal-heerkeed ugu horreysa (tusaale, 'daad heerka digniin sare') ay ula xiriirto cudur (tusaale, 'khatar kolera ah') iyo muddo la filayo (tusaale, '1 ilaa 4 toddobaad'). AI-gu wuxuu u isticmaalaa xeerarkan sida shuruudo — saameyn caafimaad kasta oo uu soo jeediyo waa in ay si toos ah ugu xigtaa ugu yaraan hal xeer, muddadeeduna ay ku dhex jirto tirada xeerkaas oo kale. Haddii aan taas la buuxin, natiijadu lama aqbalo.",
        "3. La-tashi — Kaaliyahan AI-ga (RAG chat) wuxuu ka jawaabaa su'aalaha protocol-ka caafimaad ee ay weydiiyaan shaqaalaha caafimaadka, sarkaallada DRM, ama bulshada. Wuxuu ka jawaabaa oo keliya dukumentiyada la geliyay (hagayaasha WHO, heerarka Sphere, iwm), isagoo ku daraya tixraac cad oo lagu sheegayo dukumentiga iyo qeybta. Haddii aysan wax ilo ah ku filnayn su'aasha, wuxuu si toos ah u sheegaa 'ma jiro ilo lagu kalsoonaan karo' — halkii uu wax ka soo abuuri lahaa.",
        "4. Ogeysiin — Marka xaalad caafimaad oo la xaqiijiyay ay jirto gobol, AI-gu wuxuu qori karaa qoraal ogeysiis (fariin WhatsApp, qoraal raadiye, ama warqad rasmi ah), Af-Soomaali iyo Ingiriisi labadaba. AI-gu wuxuu kaliya qoraa qoraalka sharraxaadda ah — marnaba kuma jiro qaab uu ku soo saari karo heer khatar cusub. Ogeysiisyadu waxay ahaanayaan qabyo ilaa sarkaal caafimaad ama maamule ay ansixiyaan.",
      ],
    },
    {
      id: "levels",
      heading: "Heerarka Khatarta iyo Qaacidada Digniinta ee WHO",
      body: [
        "Degdeg wuxuu isticmaalaa afar heer khatar — hooseysa, digniin, digniin sare, xaalad degdeg ah — halka hagaha shaqada ee WHO caadi ahaan uu khatarta ku qeexo saddex heer: cagaar, jaale, guduud. Tani ma aha in laga leexdo hab-dhaqanka WHO — waa mid la jaanqaadi kara WHO, oo leh hal kala-sooc dheeraad ah oo ku jira heerka guduudka.",
        "Cagaar wuxuu la mid yahay heerka hooseysa (kormeer caadi ah — wax kama beddelmayo hab-dhaqanka caadiga ah). Jaale wuxuu la mid yahay digniinta (kormeer iyo diyaargarow la kordhiyay: hubi heerka alaabta gargaarka, u sharax shaqaalaha goobta, la soco isbeddellada si dhow — iyadoon weli la bilaabin talaabo falcelin ah). Guduud wuxuu la mid yahay digniin sare iyo xaalad degdeg ah labadaba (bilaabidda talaabooyinka falcelinta ee horay loo qorsheeyay).",
        "Gudaha guduudka, waxaan sii wadnaa inaan kala saarno digniin sare iyo xaalad degdeg ah, sababtoo ah falcelinta hordhaca ah waxay ku xiran tahay muddada hore ee la haysto, mana aha kaliya heerka halista. Qiimeyn heerka digniin sare waxay siisaa mas'uuliyiinta muddo ay ku diyaariyaan alaabta iyo shaqaalaha ka hor inta aan dillaacu ama yaraanta alaabtu dhicin; qiimeyn heerka xaalad degdeg ah macnaheedu waa in saameyntu dhow tahay ama horay u socoto, waxayna u baahan tahay iskaashi la kordhiyay oo heer EOC ah (Xarunta Maareynta Xaaladaha Degdegga ah), halkii ay ka ahaan lahayd la-socod caadi ah. Haddii labadaas heer lagu daro heer guduud oo kaliya, waxaa lumi lahaa kala-sooca saxda ah ee suurtogal ka dhiga talaabada hore.",
      ],
    },
    {
      heading: "Sida aan u Xisaabtamayno AI-ga",
      body: [
        "Salaysnaan, ma aha isha been abuurka: Marxalada 2aad iyo 4aad midna kuma qori karaan tixraac aan la baari karin. Wixii aan ku salaysnayn xeerarka la baaray ama xogta la xaqiijiyay ayaa si toos ah loo diidaa.",
        "Xaqiijin qaab go'an: Jawaab kasta oo AI-gu soo saaro waxaa lagu hubiyaa qaab go'an oo tiknoolajiyad ah (isticmaalka 'zod schema'). Kuwa aan sax ahayn hal jeer ayaa dib loo isku dayaa; haddii ay wali khaldan yihiin, waxaa loo gudbiyaa 'Safka Baaritaanka' — oo maamulayaashu ku arki karaan boggga maamulka — halkii la iska indho-tiri lahaa ama si toos ah loo aqbali lahaa.",
        "Kalsooni iyo Kormeer Bini'aadam: Qiimeyn caadi ah (heerka hooseysa ama digniin) si toos ah ayaa loo daabacaa, kalsoonideedu ha ahaato waxay ahaato ha ahaatee — kalsoonidu waxay sharxaysaa intee in le'eg ayuu AI-gu ku hubaa, mana sharxayso intee in le'eg ay degdeg tahay, xogtuna si daacad ah kalsooni-hooseysa ah oo caadi ah uma baahna kormeer bini'aadam. Waxa kaliya ee la sugo waa qiimeyn sarreysa (heerka digniin sare ama xaalad degdeg ah) oo la socota kalsooni hooseysa — taasoo ah isku-darka kaliya ee khaladku, xagga kastaba, wax dhab ah saameeya. Maamule ama Sarkaal Caafimaad ayaa markaas si cad u xaqiijiya (oo daabaca) ama u diida (oo sii xannibaya) qiimeyntaas boggga maamulka — labada go'aanba, iyo qofka go'aamiyay, si joogto ah ayaa loo diiwaangeliyaa. Ogeysiisyada oo dhammina waa qabyo ilaa la ansixiyo.",
        "Diiwaangelin Buuxda: Wicitaan kasta oo AI ah — talada la siiyay, jawaabta cad, iyo natiijada xaqiijinta — waxaa lagu kaydiyaa diiwaan aan la beddeli karin. Diiwaankani waa raad-raaca hubinta ee deeqda maalgelinta, mana aha wax lagu daray dabadeed. Tani ma aha kaliya mabda' naqshadeed — diiwaanka lafteeda waxaa lagu arki karaa bogga maamulka (kaliya doorka Maamule, sababtoo ah talooyinku waxay yeelan karaan faahfaahin gudaha ah), oo lagu kala-saari karo marxalad, degmo, iyo natiijada xaqiijinta.",
      ],
    },
    {
      heading: "Kormeerka Bini'aadamka",
      body: [
        "Nidaamku wuxuu leeyahay afar door oo kala duwan: Maamule (awood buuxda), Sarkaal Caafimaad (wuxuu ansixin karaa ogeysiisyada gobolkiisa), Sarkaal Maareynta Masiibada, iyo Daawade (akhris kaliya).",
        "Qiimeyn khatar oo sarreysa (heerka digniin sare ama xaalad degdeg ah) oo la socota kalsooni AI oo hooseysa looma muujiyo dadweynaha ilaa maamule ama Sarkaal Caafimaad si cad u xaqiijiyo ama u diido — qiimeyn caadi ah (hooseysa ama digniin) si toos ah ayaa loo daabacaa, kalsoonideedu ha ahaato waxay ahaato ha ahaatee. Ogeysiisyada AI-gu qoro waxay ahaanayaan qabyo ilaa Sarkaal Caafimaad (gobolkiisa) ama Maamule (meel kasta) ay ansixiyaan — taariikhda ansixinta iyo qofka ansixiyay labaduba waa la diiwaangeliyaa.",
      ],
    },
    {
      id: "alerts",
      heading: "Taariikhda Nolosha Digniinta",
      body: [
        "Marka lagu daro ogeysiisyada (qoraalka la diyaariyay), Degdeg wuxuu la socodaa digniinaha — dhacdooyin ogeysiis ah oo leh taariikh nololeed gaar ah, oo ka duwan qoraalka ogeysiiska kasta. Digniin waxaa si ula kac ah u abuura maamule ama sarkaal caafimaad, isagoo ka bilaabaya khatar caafimaad oo horay loo xaqiijiyay; marnaba lama soo saarto si toos ah wicitaanka saadaasha habeenkasta, isla taxaddarka ay ku xiran yihiin qabyaha ogeysiisyada.",
        "Taariikhda digniin kastaa — la abuuray, la aqoonsaday, tallaabo la qaaday, natiijo la diiwaangeliyay — waxaa lagu kaydiyaa diiwaan aan la beddeli karin, halkii ay ahaan lahayd meel xaalad oo si qarsoodi ah uga leexan karta waxa dhab ahaan dhacay. Dhacdo kasta waxay diiwaangelisaa qofka falkay iyo goorta, iyo faallo ama tallaabadii la talinayay ee la fuliyay, marka ay khusayso.",
        "Daacadnimo ku saabsan waxa dhab ahaan hadda jira: Degdeg wali ma lahan xiriirin SMS, iimayl, ama WhatsApp. Digniintu waxay u muuqataa shaqaalaha oggolaanshaha leh bogga /alerts laga bilaabo xilliga la abuuro; wax lama calaamadeeyo 'la diray' ama 'la helay' ilaa dirid dhab ah dhacdo ama qof si cad u diiwaangeliyo in ay dhacday. Dhisidda qaab dirid dhab ah waa mid la qorsheeyay, la raad-raacayo, mustaqbalka — mana aha wax boggani iska dhigayo inay horeba u jirto.",
      ],
    },
    {
      heading: "Ilaha Xogta",
      body: [
        "Saadaasha roobka: Open-Meteo, oo ah adeeg bilaash ah, la isticmaalo si toos ah maalin kasta.",
        "Tilmaanta Abaarta ee ICPAC: Tilmaanta Abaarta ee Isku-darka ah (Combined Drought Indicator) ee ICPAC (Xarunta Saadaasha iyo Adeegyada Cimilada ee IGAD, oo ay aqoonsan tahay WMO) ayaa si toos ah loo soo geliyaa habeen kasta oo lagu daraa (mana lagu beddesho) qiimeynta abaarta — waxay ku salaysan tahay isku-darka SPI, qoyaanka carrada, iyo xaalada dhirta. Xogtani waa dekadal (10 maalmood) laakiin dhab ahaantii wax dib ah waxay dhacdaa 3 ilaa 13 toddobaad ka dib inta ay ICPAC daabacdo — Degdeg wuxuu si cad u sheegaa da'da xogta AI-ga, mana iska dhigo mid cusub. Waxaa lagu daabacay CC BY 4.0, waxaana lagu muujiyaa isha marka ay ku jirto qiimeyn la muujiyay (eeg docs/data-sources.md). Sidaas darteed, tilmaantani waxay ka tarjumaysaa xaalad xilliyeed la fiiriyay hal ilaa saddex bilood ka hor, ee aan ahayn xaalada maanta — bogga gobolka wuxuu si cad u muujiyaa taariikhda dekad-ka la isticmaalay. Calaamadaha gaaban ee la filayo (roobka 14-ka maalmood) waxay ka imanayaan Open-Meteo, oo la soo geliyo maalin kasta.",
        "Roobka la arkay ee CHIRPS: Xog roob oo dhab ah (satellite + saldhigyada roobka, aan ahayn saadaal) oo ka socota CHIRPS v3 (Xarunta Khataraha Cimilada, UCSB/USGS), la soo geliyo mar kasta oo la helo qaybta 5-ta maalmood ah (pentad) ee ugu dambaysay — waxaa lagu xisaabiyaa celceliska saxda ah ee gobolka (zonal mean), ee aan ahayn hal barta udub-dhexaadka degmada oo keliya. Waxaa la barbardhigaa celceliska bishaas 1991–2020 (CHPclim2) si loo soo saaro boqolkiiba farqiga — bogga degmada wuxuu si cad u muujiyaa xisaabta (mm), farqiga boqolkiiba, iyo muddada (taariikhaha) la isticmaalay. Sida CDI, waxaa loo isticmaalaa qiimeynta abaarta oo keliya, mana lagu beddesho Open-Meteo ama CDI-ga.",
        "Xogta gacanta loo geliyay: Warbixinno kale oo ka socda ICPAC, FEWS NET, iyo DPPB (aan ahayn Tilmaanta Abaarta ee kor lagu sharaxay) waxaa boggga maamulka lagu geliyaa gacan ahaan — hab ku habboon xaaladda hadda jirta ee xiriirinta xogta si toos ah aan weli si buuxda loo dhisin.",
        "Dukumentiyada Protocol-ka: Hagayaasha WHO, heerarka Sphere, iyo qaacidooyinka caafimaadka qaranka waxaa la geliyaa PDF-yo, kadibna la jajabiyaa oo la keydiyaa si kaaliyaha AI-ga uu u tixraaco.",
      ],
    },
    {
      heading: "Xaddidaadaha Hadda iyo Waxa Xiga",
      body: [
        "Si daacad ah, nidaamku wali wuxuu ku xiran yahay isku dar xog si toos ah loo helo (Open-Meteo) iyo xog gacanta loo geliyo (ICPAC/FEWS NET/DPPB) — xiriirin toos ah oo la ICPAC ah wali lama dhisin.",
        "Heerarka kalsoonida ee kaaliyaha AI-ga (heerka ugu yar ee ilaha la mid ah) waa qiyaas bilow ah, oo u baahan in la hagaajiyo marka su'aalo dhab ah iyo xog dhab ah la helo.",
        "Nidaamka gelitaanka (autha) ayaa dhawaan la dhisay. Awoodaha door kasta (Maamule, Sarkaal Caafimaad, iwm) waxaa lagu qeexaa dukumentiga xogta, laakiin bogga maareynta isticmaalayaasha wali lama dhisin — maamulayaashu waa inay si toos ah u bedelaan doorka isticmaale ee dukumentiga xogta.",
        "Taariikhda saadaasha (heerarka khatarta ee la diiwaangeliyay hore) waa la kaydiyaa oo waligeed lama tirtiro. Hadda waxaa jira kayd u gaar ah oo lagu diiwaangelinayo waxa dhabta ahaan dhacay (tirada kiisaska, la seexinta, dhimashada, ama xaqiijinta xaalado sida qaraxa cudurka ama IPC) si loo baaro sida saadaashu u sax ahayd. Kaydkani wuxuu hadda faaruq yahay — taasi waa caadi. Weli lama daabicin, mana daabici doonno, tiro-koob (%) sax ahaanshaha saadaasha ilaa xog dhab ah oo ku filan oo la ururiyo laga sameeyo xisaabin la isku halayn karo.",
      ],
    },
  ],
  frameworksCtaLabel: "Arag qaab-dhismeedyada caalamiga ah ee hagaya Degdeg",
};

const en: MethodologyContent = {
  title: "Methodology",
  intro: [
    "This page explains, in plain language, how Degdeg works — specifically, how AI sits at the core of every stage while remaining auditable, verifiable, and grounded. It's written for funder due diligence, partner review, and anyone evaluating whether the platform's claims hold up.",
    "Degdeg is developed by the AI Innovation Lab at the Armauer Hansen Research Institute (AHRI), Ethiopia's national biomedical research institute — the same accountability rules below apply regardless of that affiliation, and every claim on this page is meant to survive a skeptical read on its own.",
    "The design philosophy is simple: AI can write text and propose an assessment — but it never single-handedly decides what a patient or community is told, without being checked against a verifiable source and confirmed by a human.",
  ],
  frameworkMapTitle: "Framework Map",
  frameworkMapIntro:
    "A quick map linking Degdeg's main capabilities to the framework element each one serves — see Frameworks & Standards for the fuller detail.",
  frameworkMapRows: [
    {
      capability: "Hazard/risk levels (low/watch/warning/emergency)",
      frameworkElement: "WHO-compatible green/yellow/red tiering",
      href: "#levels",
    },
    {
      capability: "Recommended Actions layer",
      frameworkElement: "WHO Training Module 5 — linking forecasts to response actions",
      href: "/frameworks#who-training-module-5",
    },
    {
      capability: "Alert lifecycle (created → acknowledged → action taken → outcome)",
      frameworkElement: "EW4All Pillar 4 — preparedness & response",
      href: "/frameworks#ew4all",
    },
    {
      capability: "Advisories (WhatsApp/radio/memo, Somali + English)",
      frameworkElement: "EW4All Pillar 3 — warning dissemination",
      href: "/frameworks#ew4all",
    },
    {
      capability: "Stage 2 (Anticipate) — hazard-to-health-impact translation",
      frameworkElement: "WMO impact-based forecasting",
      href: "/frameworks#wmo-impact-based",
    },
    {
      capability: "Outcome storage (health_outcomes, forecast verification)",
      frameworkElement: "WHO Training Module 5 — prospective validation",
      href: "/frameworks#who-training-module-5",
    },
  ],
  sections: [
    {
      heading: "The Four-Stage Pipeline",
      body: [
        "1. Interpret — In this stage, the AI reads 14-day climate forecast data (Open-Meteo, a free public API), ICPAC's Combined Drought Indicator when a reading is available (see Data Sources below), and manually-entered bulletins from ICPAC, FEWS NET, or regional disaster-management offices. It produces two independent structured hazard assessments per woreda, every run — one for drought, one for flood — each with a severity level (low, watch, warning, emergency), a confidence rating, explicit written reasoning, and a list of exactly which data sources actually informed it. Flood assessments carry a hard constraint: there is no dedicated flood-monitoring data source yet (no river discharge or catchment data), so a flood assessment's confidence is never allowed to be anything but low, and its reasoning must say so explicitly, citing the specific local rainfall figures it used. The ICPAC drought indicator is never used for flood.",
        "2. Anticipate — The hazard assessment from stage one is reasoned over a pre-built table of 15 climate-to-health impact rules, drawn from sources like WHO guidance and Ethiopia's national malnutrition treatment protocol. Each rule encodes a relationship — e.g. \"flood at warning level\" links to \"cholera outbreak risk\" within a stated time window (e.g. \"1 to 4 weeks\"). The AI treats these rules as hard constraints: every anticipated health risk it produces must cite at least one matching rule, and its timing must fall inside that rule's stated range. Output that doesn't meet this bar is rejected outright, not softened or approximated.",
        "3. Advise — The AI advisor (a retrieval-grounded chat assistant) answers protocol questions from health workers, disaster-management officers, or community members. It answers only from ingested source documents (WHO guidelines, Sphere standards, etc.), with an explicit citation naming the document and section for every claim. If there isn't a good enough match in the source material, it says so plainly — \"not in my sources\" — instead of generating a plausible-sounding but ungrounded answer.",
        "4. Advise (Generate) — Once a region has a confirmed health situation, the AI can draft advisory text — a WhatsApp message, a radio script, or a formal memo — in both Somali and English. The AI writes only the narrative wording; it has no mechanism to produce a new risk level in this stage. Every advisory is a draft until a health officer or admin reviews and approves it.",
      ],
    },
    {
      id: "levels",
      heading: "Hazard Levels & the WHO Alert Framework",
      body: [
        "Degdeg uses four hazard levels — low, watch, warning, emergency — where WHO's operational alerting guidance typically frames risk in three tiers: green, yellow, red. This isn't a departure from WHO practice; it's WHO-compatible, with one additional operational distinction folded into the red tier.",
        "Green maps to low (routine surveillance — no change to standard practice). Yellow maps to watch (enhanced monitoring and preparedness: check supply levels, brief field staff, track trends closely — without yet triggering a response). Red maps to warning and emergency together (initiate predefined response actions).",
        "Inside red, we keep warning and emergency distinct because anticipatory action depends on lead time as much as severity. A warning-level assessment gives responders a window to pre-position supplies and staff before an outbreak or shortage materializes; an emergency-level assessment means impact is imminent or already underway, and needs escalated, EOC-level (Emergency Operations Center) coordination rather than routine follow-up. Collapsing the two into a single red tier would erase exactly the distinction that makes early action possible.",
      ],
    },
    {
      heading: "How We Keep the AI Accountable",
      body: [
        "Grounding, not freestyling: Stages 2 and 4 cannot output an unsupported claim. Anything not traceable to a vetted rule or confirmed data is rejected automatically, before a human ever sees it.",
        "Structured validation: Every AI response is checked against a strict technical schema. Malformed or non-compliant output is retried once; if it still fails, it's routed to a review queue that admins can browse in the admin panel, rather than silently discarded or force-accepted.",
        "Confidence + human-in-the-loop: A routine assessment (low or watch severity) publishes automatically, regardless of confidence — confidence describes how sure the AI is, not how urgent the finding is, and an honestly-low-confidence routine reading doesn't need a human gatekeeper. Only an elevated assessment (warning or emergency severity) paired with low confidence is held back from public display, because that's the one combination where a wrong call in either direction — a false alarm or a missed warning — actually matters. An administrator or health officer then explicitly confirms (publishes it) or rejects (keeps it hidden) the assessment in the admin panel; either decision, and who made it, is permanently recorded. Every advisory, regardless of confidence, stays a draft until a human approves it.",
        "Full audit logging: Every AI call — the prompt it was given, the exact response, and the validation outcome — is written to an immutable log. That log is, in effect, the methodology annex: it's how a reviewer can verify the claims on this page against what the system actually did. This isn't just a design principle — the log itself is browsable in the admin panel (Admin role only, since prompts can contain internal detail), filterable by stage, woreda, and validation outcome.",
      ],
    },
    {
      heading: "Human Oversight",
      body: [
        "The system defines four roles: Admin (full access), Health Officer (can approve advisories for their assigned region), Disaster Risk Management (DRM) Officer, and Viewer (read-only).",
        "An elevated hazard assessment (warning or emergency severity) paired with low AI confidence is withheld from public display until an admin or health officer explicitly confirms or rejects it — a routine low/watch assessment publishes automatically regardless of confidence. AI-drafted advisories stay in draft status until a Health Officer (for their own region) or Admin (any region) approves them — both the approval timestamp and the approver are recorded.",
      ],
    },
    {
      id: "alerts",
      heading: "Alert Lifecycle",
      body: [
        "Beyond advisories (drafted communication content), Degdeg tracks alerts — notification events with their own lifecycle, separate from any advisory text. An alert is created deliberately by an admin or health officer from a specific, already-confirmed health risk; it is never generated automatically by the nightly forecast pipeline, the same caution that governs advisory drafts.",
        "Every alert's history — created, acknowledged, action taken, outcome recorded — is kept as an append-only event log, not a status field that could silently drift from what actually happened. Each event records who did it and when, plus a comment or which recommended action was performed, where relevant.",
        "Honesty about what's real today: Degdeg has no SMS, email, or WhatsApp delivery integration yet. An alert is visible to authorized staff on the /alerts dashboard from the moment it's created; nothing is ever marked 'sent' or 'received' unless a real dispatch happens or a human explicitly records that it did. Building an actual delivery channel is planned, tracked, future work — not something this page pretends already exists.",
      ],
    },
    {
      heading: "Data Sources",
      body: [
        "Rainfall forecasts: Open-Meteo, a free public API, pulled automatically on a daily schedule.",
        "ICPAC drought indicator: ICPAC's (IGAD Climate Prediction and Applications Centre, a WMO-accredited regional climate centre) Combined Drought Indicator is ingested automatically every night as an additional input to (never a replacement for) the drought assessment — built from precipitation, soil moisture, and vegetation anomalies combined. The data is nominally dekadal (every 10 days) but in practice ICPAC publishes each dekad 3-13 weeks after it occurred; Degdeg states that real age to the AI and in its reasoning rather than treating an old reading as current. Licensed CC BY 4.0, attributed wherever it informs a displayed assessment (see docs/data-sources.md for exactly what was verified before this was built). In practice, this means the indicator reflects observed seasonal conditions from one to three months earlier, not current-day state — the woreda panel shows the exact dekad date behind each reading so that distinction is never hidden. Short-range signals (the 14-day rainfall forecast) come from the separate daily Open-Meteo pull instead.",
        "CHIRPS observed rainfall: a genuine rainfall observation (satellite + rain-gauge stations, not a forecast) from CHIRPS v3 (Climate Hazards Center, UCSB/USGS), ingested for each new 5-day period as it's published — computed as a true zonal mean over each woreda's full boundary polygon, not a single center-point sample. Compared against the 1991-2020 monthly normal (CHPclim2) to produce a percent anomaly; the woreda panel shows the exact millimeters, the anomaly, and the date range used. Like the CDI, this feeds the drought assessment only, additive to (never replacing) Open-Meteo or the CDI.",
        "Manually-entered data: other bulletins from ICPAC, FEWS NET, and regional disaster-management offices (distinct from the automated drought indicator above) are currently entered by hand through the admin panel — a pragmatic bridge while further direct automated integrations are built out.",
        "Protocol documents: WHO guidelines, Sphere standards, and national health protocols are ingested as PDFs, chunked, and indexed so the AI advisor can retrieve and cite them.",
      ],
    },
    {
      heading: "Current Limitations & Roadmap",
      body: [
        "In the interest of being straightforward: the system currently relies on a mix of automated (Open-Meteo) and manual (ICPAC/FEWS NET/DPPB) data entry — a direct automated integration with ICPAC has not yet been built.",
        "The AI advisor's minimum-confidence threshold for answering (rather than refusing) is a starting estimate, not yet calibrated against real field queries — that calibration is itself a planned, fundable piece of work.",
        "Authentication was only recently wired up. Role assignment (who becomes a Health Officer or Admin, and for which region) is currently done directly against the database rather than through a self-service admin UI — that's the next piece of access-control work.",
        "Forecast history (past hazard-level assessments) is preserved and never overwritten. A store for what actually happened on the ground — case counts, admissions, deaths, or a confirmed outbreak/IPC threshold — now exists too, so a forecast can eventually be checked against reality. That store is empty today, and that's expected, not a problem: no outcome data is ever backfilled or invented, only entered from a named real source. We will not publish an accuracy percentage or any other performance metric until enough real outcome data has accumulated to calculate one honestly.",
      ],
    },
  ],
  frameworksCtaLabel: "See the international frameworks that guide Degdeg",
};

export const methodologyContent: Record<Language, MethodologyContent> = { so, en };

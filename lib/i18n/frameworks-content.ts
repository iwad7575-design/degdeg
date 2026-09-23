import type { Language } from "./dictionaries";

export type Framework = {
  id: string;
  name: string;
  /** Short form for the landing page's compact "Guided by" strip -- several official names are too long for a pill chip. */
  shortName: string;
  issuingBody: string;
  summary: string;
  alignment: string[];
  /** Explicit "what this framework covers that we do NOT address" — omitted only for frameworks with nothing to disclaim (e.g. Sendai, referenced only as context). */
  outOfScope?: string[];
  sourceLabel: string;
  sourceUrl: string;
};

export type FrameworksContent = {
  title: string;
  intro: string[];
  frameworks: Framework[];
  notClaimedTitle: string;
  notClaimedIntro: string;
  notClaimedItems: string[];
  alignmentLabel: string;
  outOfScopeLabel: string;
  sourceLinkLabel: string;
  methodologyCtaLabel: string;
};

const so: FrameworksContent = {
  title: "Qaab-dhismeedyada & Heerarka",
  intro: [
    "Go'aannada naqshadaynta Degdeg waxaa hagaya, waxaana lala jaanqaadaa, dhowr qaab-dhismeed caalami ah oo ku saabsan ogeysiiska hore, taageerada go'aanka caafimaad-cimilada, iyo yaraynta khatarta masiibooyinka. Boggan si cad ayuu u sheegayaa waxa la-jaanqaadkaasi ka dhab ah dhinaca alaabta — sidoo kalena, si aan ka yarayn, waxa uusan ahayn: Degdeg lagama shahaado (certified), lagama aqoonsan (endorsed), lagama ansaxo (accredited), mana lahan wadashaqeyn rasmi ah (partnership) hay'ad kasta oo hoos ku xusan, mana ku hirgelinno hab-xisaabineed kood kasta ama dhibco (score) la xisaabiyo.",
    "Wixii faahfaahin farsamo oo ku saabsan sida wadanuu-jeexa AI-ga (pipeline) loo xaqiijiyo oo loo baaro, eeg Bogga Habraaca Farsamada.",
  ],
  frameworks: [
    {
      id: "ew4all",
      name: "Early Warnings for All (EW4All)",
      shortName: "EW4All",
      issuingBody: "Hindise Qaramada Midoobay ah, oo ay hoggaamiyaan WMO iyo UNDRR, oo ay la socdaan ITU iyo IFRC",
      summary:
        "Dadaal Qaramada Midoobay oo balaadhan si qof kasta oo dhulka ku nool uu u helo nidaam ogeysiis hore oo badbaadin nafta ah dhammaadka 2027 — hadda, ku dhawaad 40% oo Afrika ah ayaa leh daboolkaas.",
      alignment: [
        "Waxaan isticmaalnaa (consume), mana soo saarno, xogta la arkay (satellite Earth Observation) iyo saadaasha — Degdeg wuxuu ku yaal hoosta ogaanshaha iyo saadaynta, mana ku jiro gudaha. Tan waxaa ka mid ah Open-Meteo (saadaasha roobka), CHIRPS (roobka la arkay), NDVI (xaalada dhirta), GloFAS (qulqulka webiyada la saadaaliyay), iyo Tilmaanta Abaarta ee Isku-darka ah ee ICPAC — Xarunta Saadaasha iyo Adeegyada Cimilada ee IGAD, oo ah xarun gobol oo ay si rasmi ah u aqoonsan tahay WMO. Waxaan isticmaalnaa xogtooda oo furan — tani waa isticmaal, ee aan ahayn wadashaqeyn rasmi ah (partnership).",
        // TODO(so): translator review -- second sentence is new (scope limit).
        "Hadda si weyn ayaan ugu gacan-geysanaa Pillar 1 (aqoonta khatarta): xogta Earth Observation ee CHIRPS, ICPAC, NDVI, iyo GloFAS waxaan u rognaa tilmaamayaal heer-degmo ah dal kasta oo iskaashiga ka mid ah, oo isku dhafan saadaasha, si loo soo saaro qiimeyn khatar caafimaad oo degmo kasta gaar u ah, oo ku salaysan jadwal xeerar la tixraacayo. Xeerarka laftooda waxaa kaliya la hirgeliyaa halka hay'adda iskaashiga ay ku heshiiyeen — maanta, Itoobiya oo kaliya; meelaha kale tilmaamayaasha waa la daabacaa iyadoon qiimeyn lagu darin.",
        "Waxaan gacan ka geystaa Pillar 3 (faafinta iyo isgaarsiinta digniinta) ogeysiisyo lagu qoray Af-Soomaali iyo Ingiriisi, oo qaab WhatsApp, raadiye, iyo warqad rasmi ah leh.",
        "Waxaan gacan ka geystaa Pillar 4 (diyaargarowga iyo falcelinta) iyadoo la adeegsanayo lakabka Tallaabooyinka La Talinayo iyo taariikhda nolosha digniinta (laga bilaabo abuurista ilaa aqoonsiga, tallaabada la qaaday, iyo natiijada).",
      ],
      sourceLabel: "earlywarningsforall.org",
      sourceUrl: "https://earlywarningsforall.org/",
    },
    {
      id: "who-operational-framework",
      name: "Qaab-dhismeedka Hawlgalka ee WHO ee Dhisidda Nidaamyada Caafimaad ee La Qabsan Kara Cimilada oo Kaarboon Hooseeya",
      shortName: "Qaab-dhismeedka WHO ee Cimilada",
      issuingBody: "Ururka Caafimaadka Adduunka (WHO), 2023",
      summary:
        "Toban qaybood oo loogu talagalay nidaamyada caafimaad ee la qabsan kara isbeddelka cimilada, oo lagu xardhay lixda qaybood ee nidaamka caafimaadka ee WHO.",
      alignment: [
        "Kormeerka khatarta oo isku dhafan iyo nidaamyada ogeysiiska hore — waa shaqada aasaasiga ah ee Degdeg.",
        "Barnaamijyada caafimaad ee ku salaysan xogta cimilada — jadwalka xeerarka saameynta oo ku xiraya xaaladaha khatarta barnaamijyo gaar ah oo caafimaad/nafaqo.",
        "Nidaamyada macluumaadka caafimaadka — qaab-dhismeedka xogta ee aan waligeed la tirtirin (hazard/health-risk/outcome) iyo diiwaanka baaritaanka ee dhammaan wicitaanada AI.",
      ],
      outOfScope: [
        "Ma taabanno dhismayaasha caafimaad ee kaarboon-hooseeya, maalgelinta la sii wadi karo, ama tababarka shaqaalaha caafimaadka ee cimilada — qaybahaas qaab-dhismeedku wuxuu ka baxsan yahay baaxadda hadda ee Degdeg.",
      ],
      sourceLabel: "who.int",
      sourceUrl:
        "https://www.who.int/news/item/09-11-2023-who-unveils-framework-for-climate-resilient-and-low-carbon-health-systems",
    },
    {
      id: "wmo-impact-based",
      name: "Tilmaamaha WMO ee Adeegyada Saadaasha iyo Digniinta ee Saameynta-ku-salaysan (Multi-hazard)",
      shortName: "Tilmaamaha WMO (Saameynta)",
      issuingBody: "Ururka Cimilada Adduunka (WMO)",
      summary:
        "U gudubka \"waa maxay cimiladu noqon doonto\" una gudubka \"waa maxay waxa cimiladu fali doonto\" — oo ku daraya baarista soo-gaadhista (exposure) iyo nabar-qabashada (vulnerability), ee aan ahayn kaliya cabbirka khatarta.",
      alignment: [
        "Tanina waa fikradda aasaasiga ah ee Degdeg: Marxaladda 2aad (Filasho) ee wadanuu-jeexa waxay u jirtaa gaar ahaan in loo rogo heerka khatarta saameyn caafimaad la filayo, ee aan ahayn kaliya in la sheego heerka roobka ama abaarta.",
        "Saameyn kasta oo la filayo waxay tixraacdaa xeer gaar ah oo ku xiraya xaalad khatar, saameyn caafimaad, muddo la filayo, iyo jidka sababeed — ee aan ahayn calaamad heerka guud ah oo aan waxba tixraacayn.",
        "Hadda waxaan isku darnaa caddayn Earth Observation oo la arkay (CHIRPS, NDVI, ICPAC) iyo saadaal (Open-Meteo, GloFAS) — taasoo ka dhawaanaysa tilmaamahan WMO ka sii badan sidii ay ahayd, iyadoo qiimeyntu aysan ku salaysnayn saadaal keliya.",
      ],
      outOfScope: [
        "Si daacad ah: waxaan samaynaa u-rogitaanka saameynta, weli ma samayn khatar lagu miisaamay nabar-qabashada (vulnerability). Lakabka soo-gaadhista/nabar-qabashada (dadka, awoodda nidaamka caafimaadka, WASH, culeyska cudurrada hore) wali lama dhisin — eeg \"Waxaan Hadda Sheegan Karin\" hoose.",
      ],
      sourceLabel: "library.wmo.int",
      sourceUrl: "https://library.wmo.int/records/item/54669-wmo-guidelines-on-multi-hazard-impact-based-forecast-and-warning-services",
    },
    {
      id: "who-training-module-5",
      name: "Moduleka Tababarka Cimilada & Caafimaadka ee WHO — Module 5 (Qiimeynta iyo Saadaynta Saameynta Caafimaadka)",
      shortName: "Module-ka Tababarka WHO",
      issuingBody: "Ururka Caafimaadka Adduunka (WHO)",
      summary:
        "Agabka tababarka ee WHO ee ku saabsan taageerada go'aanka (ee ka sarreysa saadaynta kaliya), heerarka digniinta, warbixinnada toddobaadlaha ah, xaqiijinta hore-loo-arko (prospective), iyo isku-xirka saadaasha iyo tallaabooyinka falcelinta — buugga hage ee Degdeg naqshadaynteedu horeba ugu tixraacayso.",
      alignment: [
        "Hadda waa firfircoon: heerarka khatarta/caafimaadka (hooseysa/digniin/digniin sare/xaalad degdeg ah), lakabka Tallaabooyinka La Talinayo, iyo taariikhda buuxda ee nolosha digniinta (la abuuray → la aqoonsaday → tallaabo la qaaday → natiijo la diiwaangeliyay).",
        "Hadda waa firfircoon: taariikhda saadaasha waa la kaydiyaa si joogto ah, waligeedna lama tirtiro — shuruud lagama maarmaan u ah xaqiijin kasta oo mustaqbalka la sameeyo.",
        "Waa la dhisay laakiin waxay sugayaan xog: xaqiijinta hore-loo-arko / cabbirrada waxqabadka saadaasha. Kaydka natiijooyinka wuu jiraa (`health_outcomes`), laakiin ma daabicno tiro-koob sax ahaanshaha ilaa xog dhab ah oo kormeer caafimaad ah taageerto mid — eeg docs/verification-readiness.md.",
      ],
      sourceLabel: "who.int",
      sourceUrl: "https://www.who.int/publications-detail-redirect/climate-change-and-health-training-modules",
    },
    {
      id: "inform-climate-change",
      name: "INFORM Climate Change",
      shortName: "INFORM Climate Change",
      issuingBody: "Xarunta Cilmi-baarista Wadajirka ah ee Midowga Yurub (European Commission Joint Research Centre)",
      summary:
        "Qaab-dhismeed fikrad iyo tusmo khatar oo isku dhafan, oo laga dhisay khatarta (hazard), soo-gaadhista (exposure), nabar-qabashada (vulnerability), iyo awoodda u-qabsiga (coping capacity).",
      alignment: [
        "Ma hirgelinno INFORM, mana xisaabinno wax dhibco (score) ah oo INFORM ah oo nooc kasta ah.",
        "Waxay nagu kaalmeysaa sida aan uga fikirno farqiga u dhexeeya khatar iyo halis — qaab-dhismeedka xogtayada ee hazard_states → health_risks wuxuu ka tarjumayaa farqigaas sax ahaan, isagoo ah laba jadwal oo kala duwan oo si cad isugu xiran, ee aan ahayn hal \"heer halis\" oo isku dhafan.",
        "Dhinaca soo-gaadhista/nabar-qabashada/awoodda-u-qabsiga ee qaab-dhismeedka INFORM waa qaybta aanan weli dhisin — eeg \"Waxaan Hadda Sheegan Karin\" hoose.",
      ],
      sourceLabel: "drmkc.jrc.ec.europa.eu",
      sourceUrl: "https://drmkc.jrc.ec.europa.eu/inform-index/INFORM-Climate-Change/INFORM-Climate-Change-Tool",
    },
    {
      id: "sendai",
      name: "Qaab-dhismeedka Sendai ee Yaraynta Khatarta Masiibooyinka 2015–2030",
      shortName: "Qaab-dhismeedka Sendai",
      issuingBody: "Xafiiska Qaramada Midoobay ee Yaraynta Khatarta Masiibooyinka (UNDRR)",
      summary:
        "Heshiiska caalamiga ah ee guud ee yaraynta khatarta masiibooyinka ee EW4All hoos yimaado, oo ay u adeegto saadaynta saameynta-ku-salaysan — fahamka khatarta ka hor inta ay masiibo noqon.",
      alignment: [
        "Waxaa halkan lagu tixraacayaa sida macluumaad la siman, ee aan ahayn qaab-dhismeed Degdeg si toos ah u hirgeliyo — EW4All (kor lagu xusay) waa hindisaha hawlgalka ee lagu dabaqayo mudnaanta ogeysiiska hore ee Sendai, taasoo ah heerka aan Degdeg dhab ahaantii ku qeyb-galno.",
      ],
      sourceLabel: "undrr.org",
      sourceUrl: "https://www.undrr.org/publication/sendai-framework-disaster-risk-reduction-2015-2030",
    },
    {
      id: "national-ai-health-twg",
      name: "Kooxda Shaqada ee Farsamada ee Barnaamijyada AI ee Caafimaadka Qaranka ee Itoobiya",
      shortName: "TWG-ga AI-Caafimaadka Qaranka",
      issuingBody: "Habka maamulka AI-ga caafimaadka ee qaranka Itoobiya",
      summary:
        "Kooxda shaqada ee farsamada ee qaranka ee isku-duwaysa barnaamijyada iyo siyaasadda AI-ga ee qaybta caafimaadka Itoobiya.",
      alignment: [
        "Hoggaamiyeyaasha AI Innovation Lab-ka AHRI waa xubno ka tirsan Kooxdan Shaqada ee Farsamada, waxayna sidoo kale yihiin xubno khibrad leh oo ka tirsan CHOICE (Coalition for Health AI Innovation and Ethics, oo ah hindise Africa CDC oo uu hogaamiyo AHRI) — arag toos ah oo ku saabsan maamulka AI-ga caafimaadka qaranka, ee aan ahayn kaliya la-jaanqaad qaab-dhismeed dibadeed ah.",
        "Tani waa xaqiiqo ku saabsan cidda soo saarta Degdeg, ee aan ahayn sheegasho ah in Degdeg lafteedu ay dib u eegtay ama aqoonsatay Kooxda Shaqada ama CHOICE.",
      ],
      sourceLabel: "ai.ahri.gov.et",
      sourceUrl: "https://ai.ahri.gov.et/",
    },
  ],
  notClaimedTitle: "Waxaan Hadda Sheegan Karin",
  notClaimedIntro:
    "Cad-cadaynta waxa wali dhismaha ku jira waa hadhaag lagu kalsoonaan karo, ma aha itaal-daro — kani waa waxa Degdeg aanu weli samayn:",
  notClaimedItems: [
    "Miisaaminta nabar-qabashada/soo-gaadhista (dadka, awoodda nidaamka caafimaadka, WASH, culeyska cudurrada hore, sugnaanta cuntada, barakac) — khatarta la filayo hadda waxay ku saleysan tahay khatarta cimilada oo keliya, wali lagama hagaajin cidda saameysa iyo intee in le'eg ay u diyaar tahay.",
    "Cabbirrada waxqabadka saadaasha (sax ahaanshaha, isku-dheelitirka, xaqiijinta muddada la filayo) — kaydka natiijooyinka wuu jiraa, laakiin si ula kac ah ayuu u faaruq yahay ilaa xog dhab ah oo kormeer caafimaad ah la ururiyo — eeg docs/verification-readiness.md.",
    "Gudbinta digniinta ee dhowr qaab (SMS, iimayl, dirid otomaatig ah oo WhatsApp ah) — digniinuhu waxay hadda u muuqdaan shaqaalaha gasha oo keliya bogga guudmarka — xiriirin dirid oo la dhisay wali lama lahan.",
    "Isku-xirka DHIS2 — xiriirin la nidaamka macluumaadka caafimaadka ee qaranka Itoobiya wali lama dhisin — tani ayaa noqon lahayd jidka dabiiciga ah ee xogta kormeerku uu si toos ah ugu geli lahaa halkii laga geli lahaa gacanta.",
    "Qoyaanka carrada (soil moisture) iyo heerkulka dhulka (land surface temperature) wali lama isku darin xogta la isticmaalo.",
    "Xisaabinta xadka muddada-soo-noqnoqda (return-period thresholds) ee GloFAS wali lama dhisin — daadka qiimeyntiisu marnaba kama badnaan karto 'hooseysa'.",
    "Xaddadka daadka ee la arkay (observed flood extent) wali lama soo gelin — waxaa la qiimeeyay laakiin si ula kac ah loo dib-u-dhigay.",
  ],
  alignmentLabel: "Sida Degdeg u Tarjumayo",
  outOfScopeLabel: "Waxa aan Ka Baxsanayn",
  sourceLinkLabel: "Ilaha Rasmiga ah",
  methodologyCtaLabel: "Faahfaahinta farsamada — eeg Bogga Habraaca Farsamada",
};

const en: FrameworksContent = {
  title: "Frameworks & Standards",
  intro: [
    "Degdeg's design choices are informed by, and designed in alignment with, a set of international frameworks for early warning, climate-health decision support, and disaster risk reduction. This page states plainly what that alignment means in product terms — and, just as importantly, what it doesn't: Degdeg is not certified, endorsed, accredited, or in partnership with any of the bodies below, and does not implement any of their scoring methodologies.",
    "For deeper technical detail on how the AI pipeline itself is grounded, validated, and audited, see the Methodology page.",
  ],
  frameworks: [
    {
      id: "ew4all",
      name: "Early Warnings for All (EW4All)",
      shortName: "EW4All",
      issuingBody: "UN initiative, co-led by WMO and UNDRR, with ITU and IFRC",
      summary:
        "A UN-wide push for every person on Earth to be covered by a life-saving early warning system by the end of 2027 — today, only around 40% of Africa has that coverage.",
      alignment: [
        "We consume, not produce, satellite Earth-observation data and forecasts — Degdeg sits downstream of detection and forecasting, not inside it. This includes Open-Meteo (rainfall forecasts), CHIRPS (observed rainfall), NDVI (vegetation condition), GloFAS (forecast river discharge), and ICPAC's Combined Drought Indicator — ICPAC (the IGAD Climate Prediction and Applications Centre) is a WMO-accredited regional climate centre. We use their openly-licensed published data — this is consumption, not a partnership.",
        "We now contribute more substantially to Pillar 1 (risk knowledge): Earth-observation data from CHIRPS, ICPAC, NDVI, and GloFAS is processed into district-level indicators across each partner country, combined with forecast data, to produce anticipated health risk grounded in a cited rules table. The rules themselves are applied only where the partner institution has co-designed and agreed them — today, Ethiopia alone; elsewhere the indicators are published without an assessment on top.",
        "We contribute to Pillar 3 (warning dissemination and communication) with advisories drafted in Somali and English across WhatsApp, radio, and formal-memo formats.",
        "We contribute to Pillar 4 (preparedness and response) through the Recommended Actions layer and the alert lifecycle (created, acknowledged, action taken, outcome recorded).",
      ],
      sourceLabel: "earlywarningsforall.org",
      sourceUrl: "https://earlywarningsforall.org/",
    },
    {
      id: "who-operational-framework",
      name: "WHO Operational Framework for Building Climate Resilient and Low Carbon Health Systems",
      shortName: "WHO Climate Resilience Framework",
      issuingBody: "World Health Organization, 2023",
      summary:
        "Ten components for climate-resilient health systems, mapped to the six WHO health-system building blocks.",
      alignment: [
        "Integrated risk monitoring and early warning systems — Degdeg's core function.",
        "Climate-informed health programmes — the impact rules table links hazard conditions to specific disease/nutrition programme responses.",
        "Health information systems — an append-only hazard/health-risk/outcome data model and a full audit log of every AI call.",
      ],
      outOfScope: [
        "We do not address low-carbon health facilities, sustainable financing, or health workforce climate training — those components of the framework are outside Degdeg's current scope.",
      ],
      sourceLabel: "who.int",
      sourceUrl:
        "https://www.who.int/news/item/09-11-2023-who-unveils-framework-for-climate-resilient-and-low-carbon-health-systems",
    },
    {
      id: "wmo-impact-based",
      name: "WMO Guidelines on Multi-hazard Impact-based Forecast and Warning Services",
      shortName: "WMO Impact-based Forecasting",
      issuingBody: "World Meteorological Organization",
      summary:
        "The shift from forecasting \"what the weather will be\" to \"what the weather will do\" — incorporating exposure and vulnerability, not just hazard magnitude.",
      alignment: [
        "This is our core thesis: Stage 2 (anticipate) of the pipeline exists specifically to translate a hazard level into an anticipated health impact, not just report rainfall or drought severity.",
        "Every anticipated impact cites a specific rule linking hazard condition, health outcome, lead time, and pathway — not a generic severity label.",
        "We now combine observed Earth-observation evidence (CHIRPS, NDVI, ICPAC) with forecast data (Open-Meteo, GloFAS) — closer to this guidance than an assessment built on forecast alone.",
      ],
      outOfScope: [
        "Honestly: we do impact-based translation, not yet vulnerability-weighted risk. Our vulnerability/exposure layer (population, health-system capacity, WASH, baseline disease burden) doesn't exist yet — see \"What We Don't Claim Yet\" below.",
      ],
      sourceLabel: "library.wmo.int",
      sourceUrl: "https://library.wmo.int/records/item/54669-wmo-guidelines-on-multi-hazard-impact-based-forecast-and-warning-services",
    },
    {
      id: "who-training-module-5",
      name: "WHO Climate and Health Training Modules — Module 5 (Assessment and Prediction of Health Impacts)",
      shortName: "WHO Training Module 5",
      issuingBody: "World Health Organization",
      summary:
        "WHO's own reference material on decision-support over prediction, alert thresholds, weekly bulletins, prospective validation, and linking forecasts to response actions — the playbook Degdeg's design already draws on.",
      alignment: [
        "Live today: hazard/risk levels (low/watch/warning/emergency), the Recommended Actions layer, and the full alert lifecycle (created → acknowledged → action taken → outcome recorded).",
        "Live today: forecast history is preserved permanently and never overwritten — a prerequisite for any future validation.",
        "Architected but awaiting data: prospective validation / forecast performance metrics. The outcome-storage container exists (`health_outcomes`), but we publish no accuracy figure until real surveillance data supports one — see docs/verification-readiness.md.",
      ],
      sourceLabel: "who.int",
      sourceUrl: "https://www.who.int/publications-detail-redirect/climate-change-and-health-training-modules",
    },
    {
      id: "inform-climate-change",
      name: "INFORM Climate Change",
      shortName: "INFORM Climate Change",
      issuingBody: "European Commission Joint Research Centre (JRC)",
      summary:
        "A conceptual framework and composite risk index built from hazard, exposure, vulnerability, and coping capacity.",
      alignment: [
        "We do not implement INFORM or compute an INFORM score of any kind.",
        "It informs how we think about the difference between a hazard and a risk: our hazard_states → health_risks data model reflects exactly that distinction, kept as two separate, explicitly linked tables rather than one collapsed \"risk level.\"",
      ],
      outOfScope: [
        "The exposure/vulnerability/coping-capacity side of INFORM's model is the part we haven't built — see \"What We Don't Claim Yet\" below.",
      ],
      sourceLabel: "drmkc.jrc.ec.europa.eu",
      sourceUrl: "https://drmkc.jrc.ec.europa.eu/inform-index/INFORM-Climate-Change/INFORM-Climate-Change-Tool",
    },
    {
      id: "sendai",
      name: "Sendai Framework for Disaster Risk Reduction 2015–2030",
      shortName: "Sendai Framework",
      issuingBody: "UN Office for Disaster Risk Reduction (UNDRR)",
      summary:
        "The umbrella global agreement on disaster risk reduction that EW4All sits under, and that impact-based forecasting serves — understanding risk before it becomes a disaster.",
      alignment: [
        "Referenced here as context, not a framework Degdeg implements directly — EW4All (above) is the operational initiative pursuing Sendai's early-warning priority, and that's the level at which Degdeg actually participates.",
      ],
      sourceLabel: "undrr.org",
      sourceUrl: "https://www.undrr.org/publication/sendai-framework-disaster-risk-reduction-2015-2030",
    },
    {
      id: "national-ai-health-twg",
      name: "Ethiopia's National Artificial Intelligence in Healthcare Programs Technical Working Group",
      shortName: "National AI-Health TWG",
      issuingBody: "Ethiopia's national AI-in-health governance process",
      summary:
        "A national technical working group coordinating artificial intelligence programs and policy for Ethiopia's health sector.",
      alignment: [
        "AHRI AI Innovation Lab leadership sits on this Technical Working Group, and is also an expert member of CHOICE (the Coalition for Health AI Innovation and Ethics, an Africa CDC initiative led by AHRI) — direct visibility into national AI-in-health governance, not just external framework alignment.",
        "This is an institutional fact about who develops Degdeg, not a claim that Degdeg itself has been reviewed or endorsed by the Working Group or CHOICE.",
      ],
      sourceLabel: "ai.ahri.gov.et",
      sourceUrl: "https://ai.ahri.gov.et/",
    },
  ],
  notClaimedTitle: "What We Don't Claim Yet",
  notClaimedIntro:
    "Transparency about what's still in development is a credibility signal, not a weakness — here is what Degdeg does not yet do:",
  notClaimedItems: [
    "Vulnerability/exposure weighting (population, health-system capacity, WASH, baseline disease burden, food security, displacement) — anticipated risk is currently hazard-driven, not yet adjusted for who is exposed and how able they are to cope.",
    "Forecast performance metrics (accuracy, calibration, lead-time validation) — the outcome-storage container exists, but is empty by design until real surveillance data accumulates — see docs/verification-readiness.md.",
    "Multi-channel alert delivery (SMS, email, automated WhatsApp dispatch) — alerts are visible to signed-in staff on the dashboard today; no delivery integration exists yet.",
    "DHIS2 integration — no connection to Ethiopia's national health information system exists yet; this would be the natural path for surveillance data to enter automatically instead of by hand.",
    "Soil moisture and land surface temperature — identified candidate Earth-observation sources, not yet integrated into the data used.",
    "GloFAS return-period thresholds — not yet computed; flood assessment confidence never rises above low as a result.",
    "Observed flood extent (e.g. Copernicus Global Flood Monitoring) — evaluated and deliberately deferred, not ingested.",
  ],
  alignmentLabel: "How Degdeg Reflects This",
  outOfScopeLabel: "What's Out of Scope",
  sourceLinkLabel: "Official Source",
  methodologyCtaLabel: "See the Methodology page for the technical detail",
};

/**
 * Kiswahili: page CHROME only. The per-framework alignment bullets below are
 * dense policy prose stating exactly what Degdeg does and does NOT claim
 * about certification and endorsement -- a machine draft of that, presented
 * as finished copy, could misstate a legal relationship, so those sections
 * stay in English and FrameworksPage shows aiContentEnglishNote-style
 * notice via englishBodyNote. Out of the Kiswahili scope by design, not by
 * omission.
 */
const sw: FrameworksContent = {
  ...en,
  title: "Mifumo na Viwango",
  intro: [
    "Maamuzi ya usanifu wa Degdeg yanaongozwa na, na yameundwa kwa kuoanishwa na, mifumo kadhaa ya kimataifa ya tahadhari ya mapema, msaada wa maamuzi ya tabianchi-afya, na kupunguza hatari za maafa. Ukurasa huu unaeleza wazi maana ya uoanishaji huo kiutendaji — na, kwa umuhimu sawa, kisichokuwa: Degdeg haijathibitishwa, haijaidhinishwa, haijasajiliwa, wala haina ushirikiano rasmi na taasisi yoyote iliyo hapa chini, na haitumii mbinu zao zozote za kutoa alama.",
    "Kwa maelezo ya kina ya kiufundi kuhusu jinsi mtiririko wa AI unavyothibitishwa na kukaguliwa, tazama ukurasa wa Mbinu.",
  ],
};

export const frameworksContent: Record<Language, FrameworksContent> = { so, en, sw };

import type { Language } from "./dictionaries";

export type LandingContent = {
  badge: string;
  eyebrow: string;
  heroHeadline: string;
  heroSubline: string;
  /** Small kicker under the hero, linking to /frameworks -- "designed in alignment with", never "endorsed by". */
  frameworkKicker: string;
  /** "First deployed across 100 woredas..." -- the pilot-to-national framing line, shown between the subline and the CTAs. */
  scopeLine: string;
  ctaDemo: string;
  ctaMethodology: string;
  mapPreviewCta: string;
  mapPreviewFallback: string;
  /** aria-label for the full-preview-area link -- the map itself conveys no text to screen readers. */
  mapPreviewAriaLabel: string;
  stats: {
    /** "{n}" is replaced with the live woreda count (falls back to 100 if the query fails). */
    woredasTemplate: string;
    /** "{n}" is replaced with hours-since-last-ingest when that's under 48h old. */
    updatedAgoTemplate: string;
    /** Shown instead of updatedAgoTemplate when there's no live timestamp, or it's stale. */
    updatedNightly: string;
    eoSources: string;
    mapLayers: string;
    sources: string;
    passages: string;
    weeklyBulletin: string;
    approved: string;
  };
  /** Named data-source strip -- what each Earth-observation/forecast input contributes and its cadence. */
  dataSourcesTitle: string;
  dataSourcesIntro: string;
  dataSources: {
    name: string;
    /** Localized "Observed" or "Forecast" badge, matching the map-legend vocabulary exactly. */
    kind: string;
    contribution: string;
    cadence: string;
  }[];
  /** Short mention of the weekly bulletin as a product, with a CTA into /outlook. */
  weeklyOutlookTitle: string;
  weeklyOutlookBody: string;
  weeklyOutlookCta: string;
  problemTitle: string;
  problemIntro: string;
  problemGaps: { title: string; body: string }[];
  howItWorksTitle: string;
  howItWorksIntro: string;
  /** pillar: which EW4All pillar this stage serves -- shown as a small tag, e.g. "EW4All Pillar 2 — Forecast Data". */
  howItWorksSteps: { title: string; body: string; pillar: string }[];
  credibilityTitle: string;
  credibilityIntro: string;
  credibilityPoints: { title: string; body: string }[];
  audienceTitle: string;
  audienceBody: string;
  /** Institutional-backing band near the footer -- who develops Degdeg and why that's credible. */
  backedByLabel: string;
  backedByText: string;
  /** Compact strip placed near backedByLabel/backedByText -- framework names come from frameworksContent, this is just the label + link text. */
  guidedByLabel: string;
  guidedByCta: string;
  footer: {
    /** Short descriptor shown next to the AHRI AI Innovation Lab attribution link. */
    ahriTagline: string;
    /** One-line framework statement shown alongside the AHRI attribution, linking to /frameworks. */
    frameworkStatement: string;
    methodology: string;
    frameworks: string;
    contact: string;
  };
};

const so: LandingContent = {
  badge: "Waxaa soo saaray AHRI AI Innovation Lab",
  eyebrow: "Nidaam Ogeysiis Hore oo GIS iyo AI ku Salaysan",
  heroHeadline:
    "Waxaan isku darnaa xogta satellite-ka ee xaalada dhabta ah iyo saadaasha cimilada, kadibna waxaan u rognaa saameyn caafimaad oo la filayo — ka hor inta masiibadu noqonayo xaalad degdeg ah.",
  heroSubline:
    "Talooyin Af-Soomaali ah oo loogu talagalay shaqaalaha caafimaadka degmada — talo kastaa waxay tixraacdaa xeer protocol ah oo la xaqiijiyay, waxaana ansixiya qof ka hor inta la daabicin.",
  frameworkKicker: "Waxaa loo naqshadeeyay iyadoo la jaanqaadi karo hindisaha Qaramada Midoobay ee Early Warnings for All",
  scopeLine:
    "Waxaa markii ugu horreysay lagu hirgeliyay 100 degmo (woreda) oo ku yaal Gobolka Soomaalida — waxaana loo dhisay in lagu balaariyo Itoobiya oo dhan.",
  ctaDemo: "Daawo Muuqaalka Toos ah",
  ctaMethodology: "Akhri Habraaca Farsamada",
  mapPreviewCta: "Daawo Guudmarka Toos ah →",
  mapPreviewFallback: "Khariidadda toos ah ee guudmarka",
  mapPreviewAriaLabel: "Daawo guudmarka toos ah ee caafimaadka-cimilada ee Gobolka Soomaalida",
  stats: {
    woredasTemplate: "{n} degmo (woreda) oo la kormeeraa",
    updatedAgoTemplate: "Saadaasha {n} saacadood ka hor ayaa la cusboonaysiiyay",
    updatedNightly: "Qiimeyntu waa la cusboonaysiiyaa habeen kasta",
    eoSources: "4 ilo xog Earth Observation oo satellite ah",
    mapLayers: "7 lakab khariidad oo firfircoon",
    sources: "8 ilo protocol ah oo WHO iyo qaran ah",
    passages: "~2,000 qaybood oo protocol ah oo la diiwaangeliyay",
    weeklyBulletin: "Sokeeye Toddobaadle oo Caafimaad-Cimilo ah",
    approved: "Ogeysiis kasta waxaa ansixiya qof dhab ah",
  },
  dataSourcesTitle: "Xogta aan ku Salaynno",
  dataSourcesIntro:
    "Degdeg ma aha hal saadaal oo keliya — waxay isku dartaa xog satellite ah oo xaalada dhabta ah muujinaysa iyo saadaal cimilo, iyadoo la isticmaalayo xisaabin celceliska juqraafi ah (zonal statistics) oo ka dhacda gobolka degmada oo dhan, ee aan ahayn hal bar oo la xisaabiyo.",
  dataSources: [
    {
      name: "CHIRPS",
      kind: "La Arkay",
      contribution: "Roobka la arkay iyo kalabarkiisa (anomaly)",
      cadence: "Shan maalmood kasta (pentad)",
    },
    {
      name: "Tilmaanta Abaarta ee ICPAC (CDI)",
      kind: "La Arkay",
      contribution: "Tilmaanta Abaarta ee Isku-darka ah, oo laga soo saaray xarun gobol oo ay aqoonsan tahay WMO",
      cadence: "10 maalmood kasta (dib-u-dhac 3–13 toddobaad)",
    },
    {
      name: "NDVI (FEWS NET eVIIRS)",
      kind: "La Arkay",
      contribution: "Xaalada dhirta/daaqsinka",
      cadence: "10 maalmood kasta",
    },
    {
      name: "GloFAS",
      kind: "Saadaal",
      contribution: "Saadaalka qulqulka biyaha webiyada",
      cadence: "Maalin kasta",
    },
    {
      name: "HydroRIVERS",
      kind: "Juqraafi go'an",
      contribution: "Kala-soocidda degmooyinka webiyada ku yaal",
      cadence: "Mid go'an (lama beddesho)",
    },
    {
      name: "Open-Meteo",
      kind: "Saadaal",
      contribution: "Saadaasha roobka iyo heerkulka 14-ka maalmood ee soo socda",
      cadence: "Maalin kasta",
    },
  ],
  weeklyOutlookTitle: "Sokeeye Toddobaadle oo Caafimaad-Cimilo ah",
  weeklyOutlookBody:
    "Todobaad kasta, Degdeg wuxuu soo saaraa warbixin gobol oo koobaya xaalada khatarta, degmooyinka ugu halista badan, isbeddellada tan iyo toddobaadkii hore (oo laga xisaabiyay diiwaanka la kaydiyay, ee aan la weydiin AI-ga), iyo talooyin diyaargarow — mid kasta oo tixraacaysa xeerar la xaqiijiyay. Warbixintu waa qabyo ilaa sarkaal caafimaad ay ansixiyo.",
  weeklyOutlookCta: "Daawo Sokeeyaha Toddobaadlaha ah →",
  problemTitle: "Dhibaatada",
  problemIntro:
    "Sayniska ogeysiiska hore wuu adag yahay — laakiin saddex farac ayaa ka hortagaya inuu gaadho dadka fal gal u baahan:",
  problemGaps: [
    {
      title: "Farqiga u dhexeeya xogta iyo dadka",
      body: "Saadaasha marar badan ma gaadho xafiisyada caafimaadka degmada ama shaqaalaha caafimaadka qaab fal gal ah oo Af-Soomaali ah.",
    },
    {
      title: "Farqiga u dhexeeya cimilada iyo caafimaadka",
      body: "Khariidad cimilo aan caadi ahayn kuma sheegto sarkaalka caafimaadka in kolera laga filayo degmooyinka daadku saameeyay.",
    },
    {
      title: "Farqiga u dhexeeya digniinta iyo ficilka",
      body: "Xitaa marka digniin timaaddo, waxba uma rogna liis diyaargarow oo ku salaysan qaacido caafimaad.",
    },
  ],
  howItWorksTitle: "Sida ay u Shaqeyso",
  howItWorksIntro:
    "Afar tallaabo, mid kasta oo leh xaqiijin bini'aadantinimo oo qeexan — tixraaca xeerarka iyo ansixinta bini'aadamku marnaba lama iska daayo.",
  howItWorksSteps: [
    {
      title: "1. Fasirid",
      body: "AI-gu wuxuu ka fikiraa xog badan oo la arkay (satellite) iyo saadaal labadaba — roobka la arkay, xaalada dhirta, tilmaanta abaarta, iyo qulqulka webiyada — kadibna wuxuu soo saaraa qiimeyn khatar oo qeexan: heerka, kalsoonida, iyo sababta.",
      pillar: "EW4All Qaybta 2 — Xogta Saadaasha",
    },
    {
      title: "2. Filasho",
      body: "Qiimeynta waxaa lagu hubiyaa 15 xeer oo caafimaad-cimilo ah oo la baaray. Khatar kasta oo la filayo waa in ay tixraacdaa xeer ku habboon — soo saaris aan xeer lagu tilmaamin lama daabici doono.",
      pillar: "EW4All Qaybta 1 — Aqoonta Khatarta",
    },
    {
      title: "3. La-tali",
      body: "AI-gu wuxuu qoraa qoraalka ogeysiiska — fariin WhatsApp, qoraal raadiye, iyo warqad rasmi ah — isagoo ku salaysan oo keliya khatarrada kor lagu tixraacay, Af-Soomaali iyo Ingiriisi labadaba.",
      pillar: "EW4All Qaybta 3 — Faafinta Digniinta",
    },
    {
      title: "4. Ansixi",
      body: "Waxba si toos ah looma daabicin. Sarkaal caafimaad ama maamule ayaa dib u eega oo ansixiya ogeysiis kasta ka hor inta uu gaadhayo degmada.",
      pillar: "EW4All Qaybta 4 — Diyaargarow & Falcelin",
    },
  ],
  credibilityTitle: "Sababta aan ku kalsoonaan karno",
  credibilityIntro:
    "Nidaam AI ku dhisan uma macnaheeyo mid aan la xakameyn karin. Afar xeer oo aan la jebin karin ayaa xaqiijiya in nidaamku had iyo jeer la baari karo:",
  credibilityPoints: [
    {
      title: "Salaysnaan, ma aha isha been abuurka",
      body: "Saameynta caafimaadka la filayo waa in ay tixraacdaa ugu yaraan hal xeer oo la baaray, muddadeeduna ay ku dhex jirto xadka xeerkaas — haddii kale, lama aqbalo.",
    },
    {
      title: "Xaqiijin qaab go'an",
      body: "Jawaab kasta oo AI-gu soo saaro waxaa lagu xaqiijiyaa qaab go'an (zod schema). Kuwa aan sax ahayn ayaa dib loo isku dayaa hal jeer, kadibna loo gudbiyaa dib-u-eegis bini'aadam.",
    },
    {
      title: "Kalsooni + Kormeer Bini'aadam",
      body: "Qiimeyn kasta oo kalsoonideedu hooseyso ama heerkeedu 'xaalad degdeg ah' yahay, si toos ah ayaa looga soo saaraa arag guud ilaa maamule uu xaqiijiyo.",
    },
    {
      title: "Diiwaangelin Buuxda",
      body: "Wicitaan kasta oo AI ah — talo, qoraalka jawaabta, natiijada xaqiijinta — waa la diiwaangeliyaa. Taasi waa raad-raaca hubinta ee deeqda maalgelinta.",
    },
  ],
  audienceTitle: "Loo dhisay Xisaabiyayaasha iyo Isbeddelka",
  audienceBody:
    "Degdeg waxaa loogu talagalay wadaxaajood la xisaabiyayaasha sida UNICEF, Wellcome, iyo saraakiisha Xafiiska Caafimaadka Gobolka — nidaam la xisaabtami karo, la baari karo, oo la hubin karo, ma aha bar-bar oo AI ah oo cusub.",
  backedByLabel: "Waxaa Soo Saaray",
  backedByText:
    "Degdeg waxaa soo saaray AI Innovation Lab-ka ku hoos jira Machadka Cilmi-baarista Armauer Hansen (AHRI), oo ah machadka qaranka ee cilmi-baarista biomedical-ka ee Itoobiya. AHRI ayaa hogaaminaya CHOICE — Coalition for Health AI Innovation and Ethics, oo ah hindise ka socda Africa CDC — hoggaamiyeyaasha Machadku waxay xubin khibrad leh ka yihiin isbahaysigaas, waxayna sidoo kale xubin ka yihiin Kooxda Shaqada ee Farsamada ee Barnaamijyada AI ee Caafimaadka Qaranka ee Itoobiya. Degdeg wuxuu ku biirayaa hawlo hore u socda oo ay ka mid yihiin AI-PRESCRIBER, SUSTAIN-AI ECG, AI-HEALS AMR, iyo AI4GMP, iyo iskaashi caalami ah oo la leeyahay Makerere University AI Health Lab iyo MI4People.",
  guidedByLabel: "Waxaa Hagaya Qaab-dhismeedyada Caalamiga ah",
  guidedByCta: "Arag dhammaan qaab-dhismeedyada →",
  footer: {
    ahriTagline: "Machadka Cilmi-baarista Armauer Hansen",
    frameworkStatement:
      "Waxaa loo naqshadeeyay iyadoo la jaanqaadi karo Early Warnings for All, WHO, iyo WMO →",
    methodology: "Habraaca Farsamada",
    frameworks: "Qaab-dhismeedyada & Heerarka",
    contact: "La xiriir",
  },
};

const en: LandingContent = {
  badge: "Developed by the AHRI AI Innovation Lab",
  eyebrow: "A GIS-Enabled, AI-Powered Climate-Health Early Warning System",
  heroHeadline:
    "Combining satellite Earth observation of current conditions with climate forecasts, then turning both into anticipated health impacts — before disaster becomes an emergency.",
  heroSubline:
    "Plain-Somali advisories for woreda health workers — every recommendation cites a protocol rule and is approved by a person before it publishes.",
  frameworkKicker: "Designed in alignment with the UN Early Warnings for All initiative",
  scopeLine:
    "First deployed across 100 woredas in the Somali Region — built to scale across Ethiopia.",
  ctaDemo: "View Live Demo",
  ctaMethodology: "Read Our Methodology",
  mapPreviewCta: "View live dashboard →",
  mapPreviewFallback: "Live dashboard preview",
  mapPreviewAriaLabel: "View the live climate-health dashboard for the Somali Region",
  stats: {
    woredasTemplate: "{n} woredas monitored",
    updatedAgoTemplate: "Assessments updated {n}h ago",
    updatedNightly: "Assessments updated nightly",
    eoSources: "4 satellite Earth-observation sources",
    mapLayers: "7 interactive map layers",
    sources: "8 WHO & national protocol sources",
    passages: "~2,000 indexed protocol passages",
    weeklyBulletin: "Weekly Climate-Health Outlook bulletin",
    approved: "Every advisory human-approved",
  },
  dataSourcesTitle: "What We're Grounded In",
  dataSourcesIntro:
    "Degdeg isn't driven by a single forecast — it combines satellite-derived Earth observation of current conditions with forecast data, using true polygon zonal statistics computed across each woreda's full boundary, not a single sampled point.",
  dataSources: [
    {
      name: "CHIRPS",
      kind: "Observed",
      contribution: "Observed rainfall and its anomaly",
      cadence: "Every 5 days (pentad)",
    },
    {
      name: "ICPAC Combined Drought Indicator",
      kind: "Observed",
      contribution: "Combined Drought Indicator from a WMO-accredited regional climate centre",
      cadence: "Every 10 days (3–13 week publication lag)",
    },
    {
      name: "FEWS NET eVIIRS NDVI",
      kind: "Observed",
      contribution: "Vegetation condition",
      cadence: "Every 10 days",
    },
    {
      name: "GloFAS",
      kind: "Forecast",
      contribution: "River discharge forecast",
      cadence: "Daily",
    },
    {
      name: "HydroRIVERS",
      kind: "Static geography",
      contribution: "Riverine classification of every woreda",
      cadence: "Fixed (doesn't change)",
    },
    {
      name: "Open-Meteo",
      kind: "Forecast",
      contribution: "14-day rainfall and temperature forecast",
      cadence: "Daily",
    },
  ],
  weeklyOutlookTitle: "Weekly Climate-Health Outlook",
  weeklyOutlookBody:
    "Every week, Degdeg produces a regional bulletin summarizing the hazard picture, the highest-risk woredas, what changed since last week (computed from stored history, never asked of the model), and cited preparedness actions. The bulletin is a draft until a health officer approves it.",
  weeklyOutlookCta: "View the Weekly Outlook →",
  problemTitle: "The Problem",
  problemIntro:
    "Early warning science is strong — but three gaps keep it from reaching the people who need to act:",
  problemGaps: [
    {
      title: "The last-mile gap",
      body: "Forecasts rarely reach woreda health offices or health workers in a form they can act on, in Somali.",
    },
    {
      title: "The climate → health gap",
      body: "A rainfall anomaly map doesn't tell a health officer to expect a cholera risk window in flood-hit kebeles.",
    },
    {
      title: "The warning → action gap",
      body: "Even when warnings arrive, nothing converts them into a protocol-based preparedness checklist.",
    },
  ],
  howItWorksTitle: "How It Works",
  howItWorksIntro:
    "Four stages, each with an explicit human-auditability guarantee — rule citations and human approval are never skipped.",
  howItWorksSteps: [
    {
      title: "1. Interpret",
      body: "The AI reasons over multiple observed Earth-observation signals and forecast data together — observed rainfall, vegetation condition, a drought indicator, and river discharge — and produces a graded hazard assessment: level, confidence, and its stated reasoning.",
      pillar: "EW4All Pillar 2 — Forecast Data",
    },
    {
      title: "2. Anticipate",
      body: "The assessment is checked against 15 vetted climate → health impact rules. Every anticipated risk must cite a matching rule — uncited output is rejected, not published.",
      pillar: "EW4All Pillar 1 — Risk Knowledge",
    },
    {
      title: "3. Advise",
      body: "The AI drafts advisory text — a WhatsApp message, radio script, and official memo — grounded only in the cited risks above, in Somali and English.",
      pillar: "EW4All Pillar 3 — Warning Dissemination",
    },
    {
      title: "4. Approve",
      body: "Nothing publishes automatically. A health officer or admin reviews and approves every advisory before it reaches a woreda.",
      pillar: "EW4All Pillar 4 — Preparedness & Response",
    },
  ],
  credibilityTitle: "Why You Can Trust It",
  credibilityIntro:
    "\"AI-native\" doesn't mean unaccountable. Four non-negotiable rules keep the pipeline auditable end to end:",
  credibilityPoints: [
    {
      title: "Grounding, not freestyling",
      body: "Every anticipated health risk must cite a vetted impact rule, and its timing must fall inside that rule's range — unsupported output is rejected outright.",
    },
    {
      title: "Structured validation",
      body: "Every AI output is validated against a strict schema. Invalid output is retried once, then escalated to human review — never silently published.",
    },
    {
      title: "Confidence + human-in-the-loop",
      body: "Low-confidence or emergency-level assessments are automatically held back from public display until a human confirms them.",
    },
    {
      title: "Full audit logging",
      body: "Every AI call — prompt, model, response, validation outcome — is logged. That log is the methodology annex for due diligence.",
    },
  ],
  audienceTitle: "Built for Funders and Partners",
  audienceBody:
    "Degdeg is built for a conversation with funders like UNICEF, Wellcome, and Somali Region Health Bureau officials — a system that is accountable, auditable, and verifiable, not just another AI demo.",
  backedByLabel: "Developed By",
  backedByText:
    "Degdeg is developed by the AI Innovation Lab at the Armauer Hansen Research Institute (AHRI), Ethiopia's national biomedical research institute. AHRI leads CHOICE — the Coalition for Health AI Innovation and Ethics, an Africa CDC initiative — and Lab leadership serves as an expert member of that coalition and sits on Ethiopia's National AI in Healthcare Programs Technical Working Group. Degdeg joins an existing portfolio that includes AI-PRESCRIBER, SUSTAIN-AI ECG, AI-HEALS AMR, and AI4GMP, alongside international collaborations with the Makerere University AI Health Lab and MI4People.",
  guidedByLabel: "Guided by International Frameworks",
  guidedByCta: "See all frameworks →",
  footer: {
    ahriTagline: "Armauer Hansen Research Institute",
    frameworkStatement: "Designed in alignment with Early Warnings for All, WHO, and WMO →",
    methodology: "Methodology",
    frameworks: "Frameworks & Standards",
    contact: "Contact",
  },
};

export const landingContent: Record<Language, LandingContent> = { so, en };

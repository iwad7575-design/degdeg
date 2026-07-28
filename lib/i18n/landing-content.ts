import type { Language } from "./dictionaries";

export type LandingContent = {
  badge: string;
  heroTagline: string;
  heroOneLiner: string;
  ctaDemo: string;
  ctaMethodology: string;
  problemTitle: string;
  problemIntro: string;
  problemGaps: { title: string; body: string }[];
  howItWorksTitle: string;
  howItWorksIntro: string;
  howItWorksSteps: { title: string; body: string }[];
  credibilityTitle: string;
  credibilityIntro: string;
  credibilityPoints: { title: string; body: string }[];
  audienceTitle: string;
  audienceBody: string;
  footerTagline: string;
};

const so: LandingContent = {
  badge: "Wax soo saar ka tirsan SHIFA",
  heroTagline: "Ogeysiis Hore oo Caafimaad iyo Cimilo — Gobolka Soomaalida, Itoobiya",
  heroOneLiner:
    "Degdeg waxay saadaasha cimilada ee furan u rogtaa saameyn caafimaad oo la filayo iyo talooyin Af-Soomaali ah — ka hor inta abaarta ama daadku noqonayo xaalad degdeg ah oo caafimaad.",
  ctaDemo: "Daawo Muuqaalka Toos ah",
  ctaMethodology: "Akhri Habraaca Farsamada",
  problemTitle: "Dhibaatada",
  problemIntro:
    "Sayniska ogeysiiska hore ee cimilada wuu adag yahay — ICPAC, Google Flood Hub, FEWS NET — laakiin saddex farac oo waaweyn ayaa wali jira:",
  problemGaps: [
    {
      title: "Farqiga u dhexeeya xogta iyo dadka",
      body: "Saadaasha cimilada marnaba ma gaadho xafiisyada caafimaadka woreda-ka, shaqaalaha caafimaadka, ama beeralayda si fal gal ah oo Af-Soomaali ah.",
      },
    {
      title: "Farqiga u dhexeeya cimilada iyo caafimaadka",
      body: "Khariidad muujineysa cimilo aan caadi ahayn kuma sheegto sarkaalka caafimaadka woreda-ka in 'saddex ilaa lix toddobaad gudahood khatar kolera ah ay ku jirto degmooyinka daadku saameeyay.'",
      },
    {
      title: "Farqiga u dhexeeya digniinta iyo ficilka",
      body: "Xitaa marka digniinooyinku gaadhaan, aalad u rogta talaabooyin diyaargarow oo dhab ah oo ku salaysan qaacido caafimaad lama helo.",
      },
  ],
  howItWorksTitle: "Sida ay u Shaqeyso",
  howItWorksIntro:
    "Degdeg waa AI si buuxda u dhisan, laakiin mid la xakameeyay — hab kasta wuxuu leeyahay xaqiijin bini'aadantinimo ah oo qeexan.",
  howItWorksSteps: [
    {
      title: "1. Fasirid",
      body: "AI-gu wuxuu akhriyaa xogta saadaasha ceyriinka ah ee Open-Meteo iyo warbixinnada gacanta loo geliyay (ICPAC/FEWS NET), kadibna wuxuu soo saaraa qiimeyn khatar oo qeexan (heerka, kalsoonida, sababta).",
    },
    {
      title: "2. Filasho",
      body: "Qiimeynta khatarta ayaa lagu darsadaa jadwal xeerar caafimaad oo la baaray (15 xeer, dhammaantood la xaqiijiyay). Saameynta caafimaadka la filayo waa in ay xigtaa ugu yaraan hal xeer — soo saaris aan xeer lagu tilmaamin lama aqbalo.",
    },
    {
      title: "3. La-tashi",
      body: "Kaaliyahan AI-ga wuxuu ka jawaabaa oo keliya su'aalaha protocol-ka ee ku salaysan ilo la geliyay (WHO, Sphere), isagoo tixraac ku daraya jawaab kasta. Haddii aan wax ilo ah la helin, wuxuu si toos ah u sheegaa taas — kuma qanciyo jawaab aan la hubin.",
    },
    {
      title: "4. Ogeysiin + Ansixin Bini'aadantinimo",
      body: "AI-gu wuxuu qoraa qoraalka ogeysiiska (fariin WhatsApp, qoraal raadiye, warqad rasmi ah) — laakiin marnaba maahan mid go'aamiya heerka khatarta. Sarkaal caafimaad ama maamule ayaa dhab ahaan ansixiya ka hor inta la daabicin.",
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
  footerTagline: "Degdeg waa wax soo saar ka tirsan SHIFA. La-jaanqaadka: SCIP — taageero go'aan caafimaad ee shakhsi ahaaneed.",
};

const en: LandingContent = {
  badge: "A SHIFA product",
  heroTagline: "AI Climate-Health Early Warning — Somali Region, Ethiopia",
  heroOneLiner:
    "Degdeg turns open climate forecasts into anticipated health impacts and plain-Somali advisories — before a drought or flood becomes a health emergency.",
  ctaDemo: "View Live Demo",
  ctaMethodology: "Read Our Methodology",
  problemTitle: "The Problem",
  problemIntro:
    "Early warning science is strong — ICPAC seasonal outlooks, Google Flood Hub, FEWS NET food security projections — but three gaps persist:",
  problemGaps: [
    {
      title: "The last-mile gap",
      body: "Forecasts never reach woreda health offices, health extension workers, or pastoralist communities in Somali, in actionable form.",
    },
    {
      title: "The climate → health translation gap",
      body: "A rainfall anomaly map does not tell a woreda health officer \"expect a cholera risk window in 3–6 weeks in flood-affected kebeles.\"",
    },
    {
      title: "The anticipatory action gap",
      body: "Even where warnings arrive, no tool converts them into concrete, protocol-based preparedness checklists.",
    },
  ],
  howItWorksTitle: "How It Works",
  howItWorksIntro:
    "Degdeg is AI-native end to end — but grounded, not freestyling. Every stage carries an explicit human-auditability guarantee.",
  howItWorksSteps: [
    {
      title: "1. Interpret",
      body: "The AI reads raw forecast data (Open-Meteo) and manually-entered bulletins (ICPAC/FEWS NET), producing a structured hazard assessment — level, confidence, and stated reasoning.",
    },
    {
      title: "2. Anticipate",
      body: "The hazard assessment is reasoned over a vetted table of 15 climate→health impact rules. Every anticipated health risk must cite at least one rule — unsupported output is rejected, not published.",
    },
    {
      title: "3. Advise",
      body: "A retrieval-grounded AI assistant answers protocol questions (WHO, Sphere) only from ingested sources, with inline citations. No matching source → it says so, rather than guessing.",
    },
    {
      title: "4. Advise + Human Approval",
      body: "The AI drafts advisory text (WhatsApp message, radio script, official memo) — but never decides the risk level. A health officer or admin must approve before anything publishes.",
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
  footerTagline: "Degdeg is a SHIFA product. Sibling product: SCIP — individual clinical decision support.",
};

export const landingContent: Record<Language, LandingContent> = { so, en };

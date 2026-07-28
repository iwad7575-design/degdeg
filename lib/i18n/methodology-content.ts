import type { Language } from "./dictionaries";

export type MethodologyContent = {
  title: string;
  intro: string[];
  sections: { heading: string; body: string[] }[];
};

const so: MethodologyContent = {
  title: "Habraaca Farsamada",
  intro: [
    "Boggan wuxuu si faahfaahsan u sharxayaa sida Degdeg u shaqeeyo — gaar ahaan, sida uu AI-ga muhiimka ah ugu jiro dhammaan marxaladaha, laakiin loo dhisay hab la xakameyn karo oo la baari karo. Waxaa loogu talagalay dib-u-eegis maalgelin, xisaabtan, iyo iskaashi.",
    "Falsafadda nidaamku waa mid fudud: AI wuu qori karaa qoraal, wuuna soo jeedin karaa qiimeyn — laakiin marnaba kaligiis ma go'aamiyo waxa la sheegayo bukaanka ama bulshada, iyadoon la xaqiijin ilo la baari karo iyo hordhac bini'aadam.",
  ],
  sections: [
    {
      heading: "Afarta Marxaladood",
      body: [
        "1. Fasirid — Marxaladan, AI-gu wuxuu akhriyaa xogta saadaasha cimilada ee 14-ka maalmood ee soo socda (Open-Meteo, oo bilaash ah oo lagu heli karo internetka) iyo warbixinno gacanta loo geliyay oo ka socda ICPAC, FEWS NET, ama xafiisyada DPPB. Natiijadu waa qiimeyn hal-heer ah: nooca khatarta (abaar ama daad), heerkeeda (hooseysa, digniin, digniin sare, xaalad degdeg ah), iyo intee in le'eg ayuu AI-gu ku kalsoon yahay qiimeyntaas, isagoo si qoran u sharxaya sababta.",
        "2. Filasho — Qiimeynta khatarta marxaladii hore ayaa lagu darsadaa jadwal ah 15 xeer oo caafimaad-cimilo ah oo horay loo diyaariyay oo ay ku jiraan ilo sida WHO iyo IMAM Itoobiya. Xeerarkani waxay ku xardhan yihiin sida khatarta hal-heerkeed ugu horreysa (tusaale, 'daad heerka digniin sare') ay ula xiriirto cudur (tusaale, 'khatar kolera ah') iyo muddo la filayo (tusaale, '1 ilaa 4 toddobaad'). AI-gu wuxuu u isticmaalaa xeerarkan sida shuruudo — saameyn caafimaad kasta oo uu soo jeediyo waa in ay si toos ah ugu xigtaa ugu yaraan hal xeer, muddadeeduna ay ku dhex jirto tirada xeerkaas oo kale. Haddii aan taas la buuxin, natiijadu lama aqbalo.",
        "3. La-tashi — Kaaliyahan AI-ga (RAG chat) wuxuu ka jawaabaa su'aalaha protocol-ka caafimaad ee ay weydiiyaan shaqaalaha caafimaadka, sarkaallada DRM, ama bulshada. Wuxuu ka jawaabaa oo keliya dukumentiyada la geliyay (hagayaasha WHO, heerarka Sphere, iwm), isagoo ku daraya tixraac cad oo lagu sheegayo dukumentiga iyo qeybta. Haddii aysan wax ilo ah ku filnayn su'aasha, wuxuu si toos ah u sheegaa 'ma jiro ilo lagu kalsoonaan karo' — halkii uu wax ka soo abuuri lahaa.",
        "4. Ogeysiin — Marka xaalad caafimaad oo la xaqiijiyay ay jirto gobol, AI-gu wuxuu qori karaa qoraal ogeysiis (fariin WhatsApp, qoraal raadiye, ama warqad rasmi ah), Af-Soomaali iyo Ingiriisi labadaba. AI-gu wuxuu kaliya qoraa qoraalka sharraxaadda ah — marnaba kuma jiro qaab uu ku soo saari karo heer khatar cusub. Ogeysiisyadu waxay ahaanayaan qabyo ilaa sarkaal caafimaad ama maamule ay ansixiyaan.",
      ],
    },
    {
      heading: "Sida aan u Xisaabtamayno AI-ga",
      body: [
        "Salaysnaan, ma aha isha been abuurka: Marxalada 2aad iyo 4aad midna kuma qori karaan tixraac aan la baari karin. Wixii aan ku salaysnayn xeerarka la baaray ama xogta la xaqiijiyay ayaa si toos ah loo diidaa.",
        "Xaqiijin qaab go'an: Jawaab kasta oo AI-gu soo saaro waxaa lagu hubiyaa qaab go'an oo tiknoolajiyad ah (isticmaalka 'zod schema'). Kuwa aan sax ahayn hal jeer ayaa dib loo isku dayaa; haddii ay wali khaldan yihiin, waxaa loo gudbiyaa liiska dib-u-eegista bini'aadam ee maamulka.",
        "Kalsooni iyo Kormeer Bini'aadam: Haddii AI-gu sheego kalsoonidiisu inay hooseyso, ama heerku uu yahay 'xaalad degdeg ah,' xogtaas si toos ah ayaa looga soo saaraa arag guud ilaa maamule uu dhab ahaan xaqiijiyo boggga maamulka. Ogeysiisyada oo dhammina waa qabyo ilaa la ansixiyo.",
        "Diiwaangelin Buuxda: Wicitaan kasta oo AI ah — talada la siiyay, jawaabta cad, iyo natiijada xaqiijinta — waxaa lagu kaydiyaa diiwaan aan la beddeli karin. Diiwaankani waa raad-raaca hubinta ee deeqda maalgelinta, mana aha wax lagu daray dabadeed.",
      ],
    },
    {
      heading: "Kormeerka Bini'aadamka",
      body: [
        "Nidaamku wuxuu leeyahay afar door oo kala duwan: Maamule (awood buuxda), Sarkaal Caafimaad (wuxuu ansixin karaa ogeysiisyada gobolkiisa), Sarkaal Maareynta Masiibada, iyo Daawade (akhris kaliya).",
        "Xogta khatarta ee kalsoonideedu hooseyso ama heerkeedu yahay 'xaalad degdeg ah' looma muujiyo dadweynaha ilaa maamule uu xaqiijiyo. Ogeysiisyada AI-gu qoro waxay ahaanayaan qabyo ilaa Sarkaal Caafimaad (gobolkiisa) ama Maamule (meel kasta) ay ansixiyaan — taariikhda ansixinta iyo qofka ansixiyay labaduba waa la diiwaangeliyaa.",
      ],
    },
    {
      heading: "Ilaha Xogta",
      body: [
        "Saadaasha roobka: Open-Meteo, oo ah adeeg bilaash ah, la isticmaalo si toos ah maalin kasta.",
        "Xogta gacanta loo geliyay: Warbixinno ka socda ICPAC, FEWS NET, iyo DPPB waxaa boggga maamulka lagu geliyaa gacan ahaan — hab ku habboon xaaladda hadda jirta ee xiriirinta xogta si toos ah aan weli si buuxda loo dhisin.",
        "Dukumentiyada Protocol-ka: Hagayaasha WHO, heerarka Sphere, iyo qaacidooyinka caafimaadka qaranka waxaa la geliyaa PDF-yo, kadibna la jajabiyaa oo la keydiyaa si kaaliyaha AI-ga uu u tixraaco.",
      ],
    },
    {
      heading: "Xaddidaadaha Hadda iyo Waxa Xiga",
      body: [
        "Si daacad ah, nidaamku wali wuxuu ku xiran yahay isku dar xog si toos ah loo helo (Open-Meteo) iyo xog gacanta loo geliyo (ICPAC/FEWS NET/DPPB) — xiriirin toos ah oo la ICPAC ah wali lama dhisin.",
        "Heerarka kalsoonida ee kaaliyaha AI-ga (heerka ugu yar ee ilaha la mid ah) waa qiyaas bilow ah, oo u baahan in la hagaajiyo marka su'aalo dhab ah iyo xog dhab ah la helo.",
        "Nidaamka gelitaanka (autha) ayaa dhawaan la dhisay. Awoodaha door kasta (Maamule, Sarkaal Caafimaad, iwm) waxaa lagu qeexaa dukumentiga xogta, laakiin bogga maareynta isticmaalayaasha wali lama dhisin — maamulayaashu waa inay si toos ah u bedelaan doorka isticmaale ee dukumentiga xogta.",
      ],
    },
  ],
};

const en: MethodologyContent = {
  title: "Methodology",
  intro: [
    "This page explains, in plain language, how Degdeg works — specifically, how AI sits at the core of every stage while remaining auditable, verifiable, and grounded. It's written for funder due diligence, partner review, and anyone evaluating whether the platform's claims hold up.",
    "The design philosophy is simple: AI can write text and propose an assessment — but it never single-handedly decides what a patient or community is told, without being checked against a verifiable source and confirmed by a human.",
  ],
  sections: [
    {
      heading: "The Four-Stage Pipeline",
      body: [
        "1. Interpret — In this stage, the AI reads 14-day climate forecast data (Open-Meteo, a free public API) and manually-entered bulletins from ICPAC, FEWS NET, or regional disaster-management offices. The output is a single structured hazard assessment: hazard type (drought or flood), severity level (low, watch, warning, emergency), and how confident the AI is in that assessment — with its reasoning written out explicitly.",
        "2. Anticipate — The hazard assessment from stage one is reasoned over a pre-built table of 15 climate-to-health impact rules, drawn from sources like WHO guidance and Ethiopia's national malnutrition treatment protocol. Each rule encodes a relationship — e.g. \"flood at warning level\" links to \"cholera outbreak risk\" within a stated time window (e.g. \"1 to 4 weeks\"). The AI treats these rules as hard constraints: every anticipated health risk it produces must cite at least one matching rule, and its timing must fall inside that rule's stated range. Output that doesn't meet this bar is rejected outright, not softened or approximated.",
        "3. Advise — The AI advisor (a retrieval-grounded chat assistant) answers protocol questions from health workers, disaster-management officers, or community members. It answers only from ingested source documents (WHO guidelines, Sphere standards, etc.), with an explicit citation naming the document and section for every claim. If there isn't a good enough match in the source material, it says so plainly — \"not in my sources\" — instead of generating a plausible-sounding but ungrounded answer.",
        "4. Advise (Generate) — Once a region has a confirmed health situation, the AI can draft advisory text — a WhatsApp message, a radio script, or a formal memo — in both Somali and English. The AI writes only the narrative wording; it has no mechanism to produce a new risk level in this stage. Every advisory is a draft until a health officer or admin reviews and approves it.",
      ],
    },
    {
      heading: "How We Keep the AI Accountable",
      body: [
        "Grounding, not freestyling: Stages 2 and 4 cannot output an unsupported claim. Anything not traceable to a vetted rule or confirmed data is rejected automatically, before a human ever sees it.",
        "Structured validation: Every AI response is checked against a strict technical schema. Malformed or non-compliant output is retried once; if it still fails, it's routed to a human review queue rather than silently discarded or force-accepted.",
        "Confidence + human-in-the-loop: If the AI reports low confidence, or assesses a situation as an emergency, that assessment is automatically withheld from public display until an administrator confirms it in the admin panel. Every advisory, regardless of confidence, stays a draft until a human approves it.",
        "Full audit logging: Every AI call — the prompt it was given, the exact response, and the validation outcome — is written to an immutable log. That log is, in effect, the methodology annex: it's how a reviewer can verify the claims on this page against what the system actually did.",
      ],
    },
    {
      heading: "Human Oversight",
      body: [
        "The system defines four roles: Admin (full access), Health Officer (can approve advisories for their assigned region), Disaster Risk Management (DRM) Officer, and Viewer (read-only).",
        "Hazard data with low AI confidence or an emergency-level assessment is withheld from public display until an admin confirms it. AI-drafted advisories stay in draft status until a Health Officer (for their own region) or Admin (any region) approves them — both the approval timestamp and the approver are recorded.",
      ],
    },
    {
      heading: "Data Sources",
      body: [
        "Rainfall forecasts: Open-Meteo, a free public API, pulled automatically on a daily schedule.",
        "Manually-entered data: ICPAC, FEWS NET, and regional disaster-management bulletins are currently entered by hand through the admin panel — a pragmatic bridge while direct automated integrations are built out.",
        "Protocol documents: WHO guidelines, Sphere standards, and national health protocols are ingested as PDFs, chunked, and indexed so the AI advisor can retrieve and cite them.",
      ],
    },
    {
      heading: "Current Limitations & Roadmap",
      body: [
        "In the interest of being straightforward: the system currently relies on a mix of automated (Open-Meteo) and manual (ICPAC/FEWS NET/DPPB) data entry — a direct automated integration with ICPAC has not yet been built.",
        "The AI advisor's minimum-confidence threshold for answering (rather than refusing) is a starting estimate, not yet calibrated against real field queries — that calibration is itself a planned, fundable piece of work.",
        "Authentication was only recently wired up. Role assignment (who becomes a Health Officer or Admin, and for which region) is currently done directly against the database rather than through a self-service admin UI — that's the next piece of access-control work.",
      ],
    },
  ],
};

export const methodologyContent: Record<Language, MethodologyContent> = { so, en };

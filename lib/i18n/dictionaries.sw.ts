import type { DeepPartial, Dictionary } from "./dictionaries";

/**
 * Kiswahili interface strings.
 *
 * EVERY string in this file is a MACHINE DRAFT and has NOT been reviewed by
 * a native speaker. It is kept as one file, separate from the Somali/English
 * pair, precisely so the whole draft can be handed to a Kiswahili reviewer
 * in one piece. `npm run i18n:review-list` prints it as
 * a flat key/English/Kiswahili table; lib/i18n/coverage.test.ts fails if an
 * in-scope namespace loses coverage.
 *
 * Scope is the public interface chrome: map, region panel, legend, hover
 * tooltips, country selector, outlook and frameworks chrome, header, footer,
 * auth. The admin console and the advisory tooling are internal,
 * Ethiopia-only surfaces, deliberately left in English by
 * mergeWithEnglishFallback rather than machine-drafted -- an unreviewed
 * draft of an internal tool buys nothing and still has to be reviewed later.
 *
 * Nothing here translates AI-GENERATED text. Advisories and the weekly
 * outlook are issued for Ethiopia only, their stored rows have no Kiswahili
 * column, and there is no live translation: a Kiswahili reader sees that
 * text in English with Dictionary.aiContentEnglishNote beside it.
 *
 * TERMINOLOGY a reviewer should check first:
 *  - "Woreda" is deliberately NOT translated. It is Ethiopia's own
 *    administrative term with no established Kiswahili equivalent, and
 *    coining one would be worse than borrowing it.
 *  - Kenya county -> "Kaunti" and Uganda district -> "Wilaya" were given.
 *  - South Africa's district municipality -> "Manispaa ya Wilaya" is drafted
 *    and is the least certain of the four.
 *  - mapLayers.pendingCodesignLabel is deliberately LITERAL ("rules are
 *    waiting for national co-design"). A more fluent rendering risks reading
 *    as "there is no risk here", which on a hazard map is a safety-relevant
 *    mistranslation, not a style preference. Keep it plain.
 */
export const swOverrides: DeepPartial<Dictionary> = {
  // Proper noun, supplied unchanged so it is not reported as a coverage gap.
  appName: "Degdeg",
  tagline: "Tahadhari ya mapema ya tabianchi-afya kwa Afrika Mashariki na Kusini",
  languageToggle: { controlLabel: "Chagua lugha" },
  aiContentEnglishNote: "Maandishi haya yametolewa na AI na yanaonyeshwa kwa Kiingereza.",
  map: {
    legendTitle: "Kiwango cha Hatari",
    legendWhoLink: "Viwango vya tahadhari vinavyooana na WHO",
    loading: "Inapakia ramani...",
    noData: "Hakuna data inayotumika",
    dataAsOfTemplate: "Data hadi {time}",
    unitNameByCountry: {
      ETH: "Woreda",
      KEN: "Kaunti",
      UGA: "Wilaya",
      ZAF: "Manispaa ya Wilaya",
    },
    unitNameFallback: "Eneo",
    runFailedTodayTemplate: "Usasishaji wa leo haukukamilika. Viwango vinavyoonyeshwa ni vya {date}.",
    runFailedTemplate: "Usasishaji wa mwisho haukukamilika. Viwango vinavyoonyeshwa ni vya {date}.",
    loadErrorTitle: "Viwango vya hatari havikuweza kupakiwa",
    loadErrorBody: "Viwango vya hatari haviwezi kuonyeshwa kwa sasa. Hii haimaanishi kwamba hakuna hatari.",
    loadErrorRetry: "Jaribu tena",
  },
  freshness: {
    staleTemplate: "Data ya zamani: siku {days}",
    expiredTemplate: "Data iliyopitwa na wakati: siku {days}, haitumiki kwenye tathmini",
    staleForecastTemplate: "Utabiri wa zamani (siku tangu tarehe yake: {days})",
    expiredForecastTemplate: "Utabiri uliopitwa na wakati (siku tangu tarehe yake: {days}), hautumiki kwenye tathmini",
  },
  heldUpdate: {
    pending: "Sasisho linasubiri mapitio",
    rejected: "Sasisho la hivi karibuni halikuidhinishwa",
    lastPublishedTemplate: "Kiwango cha mwisho kilichochapishwa: {date}",
    healthImpactsNote: "Zinatokana na tathmini ya mwisho iliyochapishwa. Kuna tathmini mpya zaidi ambayo haijaonyeshwa hapa.",
  },
  mapLayers: {
    controlLabel: "Tabaka la Ramani",
    layerNames: {
      risk: "Hatari ya Tabianchi-Afya",
      drought: "Kiwango cha Hatari ya Ukame",
      flood: "Kiwango cha Hatari ya Mafuriko",
      rainfall_anomaly: "Mabadiliko ya Mvua",
      ndvi: "Hali ya Mimea",
      cdi: "Kiashiria cha Ukame (ICPAC)",
      glofas: "Mtiririko wa Mto (GloFAS)",
    },
    observedBadge: "Iliyopimwa",
    forecastBadge: "Utabiri",
    riskVintageNote: "Tathmini ya AI — inaunganisha tathmini za ukame na mafuriko zilizo hapa chini",
    droughtVintageNote:
      "Tathmini ya AI — utabiri wa siku 14 wa Open-Meteo pamoja na ushahidi uliopimwa wa CDI/CHIRPS/NDVI pale unapopatikana",
    floodVintageNote:
      "Tathmini ya AI — utabiri wa mvua wa Open-Meteo, pamoja na mtiririko wa mto wa GloFAS kwa woreda zilizo kando ya mito (Ethiopia pekee)",
    chirpsVintageTemplate: "CHIRPS iliyopimwa, pentadi {start}–{end}",
    ndviVintageTemplate: "FEWS NET eVIIRS iliyopimwa, dekadi {start}–{end} ({status})",
    interimLabel: "ya muda",
    revisedLabel: "iliyorekebishwa",
    cdiVintageTemplate: "Dekadi ya ICPAC {start} — huchapishwa kwa ucheleweshaji wa wiki 3–13",
    glofasVintageTemplate: "Utabiri wa GloFAS kwa {date} (+saa 24 mbele)",
    rainPctIgnoredLabel: "Kawaida ni chini ya mm 3 kwa siku 5: hakuna asilimia",
    rainPctUnreliableCaption: "Mahali kawaida ni mm 3–5 kwa siku 5, asilimia si ya kutegemewa",
    glofasInterimCaption:
      "Imeonyeshwa dhidi ya wastani wa muda mrefu — vizingiti vya kipindi cha kurudia bado havijakokotolewa",
    units: {
      rainfallAnomaly: "% ya kawaida",
      ndvi: "% ya wastani",
      cdi: "kipimo 0–14",
      glofas: "× wastani wa muda mrefu",
    },
    unitsShort: {
      rainfallAnomaly: "%",
      ndvi: "%",
      glofas: "×",
    },
    noUsableData: "Hakuna data inayotumika",
    notApplicable: "Haihusiki",
    // Literal on purpose -- see the TERMINOLOGY note above.
    pendingCodesignLabel: "Kanuni zinasubiri ubunifu-shirikishi wa kitaifa",
    cdiClassLabels: {
      none: "Hakuna dalili ya ukame",
      watch: "Angalizo",
      warning: "Onyo",
      alert: "Tahadhari",
      partial_recovery: "Ahueni ya sehemu",
      full_recovery: "Ahueni kamili",
    },
    chirpsBucketLabels: [
      "Upungufu mkubwa (≤-50%)",
      "Chini ya kawaida (-50% hadi -20%)",
      "Karibu na kawaida (-20% hadi +20%)",
      "Juu ya kawaida (+20% hadi +50%)",
      "Juu zaidi ya kawaida (≥+50%)",
    ],
    ndviBucketLabels: [
      "Chini zaidi ya kawaida (<70%)",
      "Chini ya kawaida (70–90%)",
      "Karibu na kawaida (90–110%)",
      "Juu ya kawaida (110–130%)",
      "Juu zaidi ya kawaida (≥130%)",
    ],
    glofasBucketLabels: [
      "Chini sana ya wastani (<0.5×)",
      "Chini ya wastani (0.5–1×)",
      "Karibu/juu ya wastani (1–2×)",
      "Imeongezeka (2–5×)",
      "Kupita kiasi (≥5×)",
    ],
  },
  countrySelector: {
    controlLabel: "Nchi",
    all: "Zote",
    ETH: "Ethiopia",
    KEN: "Kenya",
    UGA: "Uganda",
    ZAF: "Afrika Kusini",
    coverageNoteTemplate: "Nchi {count} · Ethiopia inafanya kazi",
  },
  // Only this message: the rest of the advisor stays in English (see Scope above).
  advisor: { unavailableMessage: "Mshauri hapatikani kwa muda. Tafadhali jaribu tena baadaye." },
  hazard: {
    drought: "Ukame",
    flood: "Mafuriko",
  },
  level: {
    low: "Chini",
    watch: "Angalizo",
    warning: "Onyo",
    emergency: "Dharura",
    none: "Hakuna data inayotumika",
  },
  panel: {
    titleByCountry: {
      ETH: "Maelezo ya Woreda",
      KEN: "Maelezo ya Kaunti",
      UGA: "Maelezo ya Wilaya",
      ZAF: "Maelezo ya Manispaa ya Wilaya",
    },
    titleFallback: "Maelezo ya Eneo",
    currentLevels: "Viwango vya Hatari vya Sasa",
    rainfallTitle: "Mvua ya Siku 14 Zijazo",
    rainfallUnit: "mm",
    healthImpactsTitle: "Athari za Kiafya Zinazotarajiwa",
    noHealthImpacts: "Hakuna athari za kiafya zinazotarajiwa kwenye kumbukumbu.",
    prepareTitle: "Jiandae",
    prepareIntro: "Hatua za utayari kwa kiwango cha Angalizo. Si utabiri wa ugonjwa.",
    prepareReviewedTemplate: "Imepitiwa na {name}, {date}",
    prepareBureauPendingTemplate: "v{version} — inasubiri mapitio ya Ofisi ya Afya ya Mkoa",
    prepareBureauReviewedTemplate: "v{version} — imepitiwa na Ofisi ya Afya ya Mkoa, {date}",
    prepareHeldNote: "Zinatokana na kiwango cha mwisho kilichochapishwa. Kuna tathmini mpya zaidi ambayo haionyeshwi hapa.",
    windowLabel: "Kipindi kinachotarajiwa",
    assumedTemplate: "Inadhaniwa, haijathibitishwa: {conditions}",
    assumedConditions: {
      displacement: "watu waliohama makazi",
      migration: "uhamaji wa wafugaji",
      livestock_stress: "mifugo iliyo katika hali mbaya",
      facility_in_catchment: "kituo cha afya katika eneo la mafuriko",
      inundation: "ardhi iliyofunikwa na maji",
      heatwave: "wimbi la joto",
    },
    weeksFromNow: "wiki kuanzia sasa",
    close: "Funga",
    confidence: "Uhakika wa AI",
    aiReasoningLabel: "Maelezo ya AI",
    floodLimitedDataQualifier: "Data haitoshi — imetokana na mvua ya eneo pekee",
    lowConfidenceQualifier: "Uhakika mdogo — data haitoshi",
    icpacDekadTemplate: "Kiashiria cha ukame: dekadi {date}",
    chirpsObservedTemplate: "Mvua iliyopimwa: {mm} mm",
    chirpsPeriodTemplate: "{start} hadi {end}",
    chirpsAnomalyTemplate: "{pct} ikilinganishwa na kawaida ya 1991–2020",
    rainPctIgnored: "kawaida hapa ni chini ya mm 3 kwa siku 5, kwa hiyo hakuna asilimia",
    rainPctUnreliable: "si ya kutegemewa: kawaida hapa ni mm 3–5 tu kwa siku 5",
    lastSeasonTemplate: "Msimu mkuu wa mvua uliopita ({season}): mm {mm}, {pct}% ya kawaida",
    rainySeasons: { gu: "Machi–Mei", karan: "Julai–Septemba", deyr: "Oktoba–Desemba" },
    chirpsAnomalyUnavailable: "kawaida bado haijakokotolewa",
    ndviObservedTemplate: "Mimea: {pct}% ya kawaida",
    ndviRawValueTemplate: "NDVI ghafi {value}",
    ndviInterimTag: "ya muda",
    ndviRevisedTag: "iliyorekebishwa",
    glofasReturnPeriodTemplate: "Mtiririko wa mto: {class}",
    glofasValidDateTemplate: "kwa {date}",
    glofasClassBelow2yr: "chini ya kizingiti cha kipindi cha kurudia cha miaka 2 (kawaida)",
    glofasClass2yr5yr: "kati ya vizingiti vya miaka 2 na 5 (imeongezeka)",
    glofasClass5yr20yr: "kati ya vizingiti vya miaka 5 na 20 (juu)",
    glofasClassAbove20yr: "juu ya kizingiti cha miaka 20 (kupita kiasi)",
    glofasInterimTemplate:
      "Mtiririko wa mto: {cms} m³/s{ratio} (vizingiti vya kipindi cha kurudia bado havijakokotolewa)",
    glofasInterimRatioTemplate: " ({ratio}x wastani wa muda mrefu)",
    pendingCodesignNote:
      "Kanuni za hatari kwa eneo hili zinasubiri ubunifu-shirikishi wa kitaifa — hakuna viwango vya hatari wala ushauri unaotolewa bado. Tabaka za data zilizo hapa chini zinaonyeshwa kwa marejeleo pekee.",
    dataLayersTitle: "Tabaka za Data",
    forecastAsOfTemplate: "Utabiri hadi {time}",
  },
  outlook: {
    title: "Mtazamo wa Kila Wiki wa Tabianchi-Afya",
    scopeBadge: "Eneo la Somali, Ethiopia",
    subtitle:
      "Jarida la kila wiki kwa Eneo la Somali nchini Ethiopia, kutokana na data iliyoko kwenye kumbukumbu. Wilaya za majaribio za Kenya, Uganda na Afrika Kusini hazijajumuishwa — kanuni zao za hatari bado ziko kwenye ubunifu-shirikishi wa kitaifa.",
    generate: "Tengeneza mtazamo wa wiki hii",
    generating: "Inatengeneza...",
    alreadyExists: "Mtazamo wa wiki hii tayari umetengenezwa — umeonyeshwa hapa chini.",
    noData: "Hakuna data ya kutosha kwenye kumbukumbu kutengeneza mtazamo.",
    escalated: "Utengenezaji wa AI ulishindikana na umepelekwa kwa mapitio.",
    errorMessage: "Hitilafu imetokea.",
    draftBanner: "Rasimu — bado haijaidhinishwa",
    publishedBanner: "Imechapishwa",
    approverNameLabel: "Jina la mwidhinishaji",
    approverNamePlaceholder: "Andika jina lako",
    approveButton: "Idhinisha",
    approving: "Inaidhinisha...",
    approveSuccess: "Imeidhinishwa na kuchapishwa.",
    viewPublicPage: "Tazama ukurasa wa kushiriki",
    copyLink: "Nakili",
    linkCopied: "Imenakiliwa",
    generateAdminOnly: "Ni wasimamizi pekee wanaoweza kutengeneza mtazamo mpya.",
    listTitle: "Mitazamo Iliyopita",
    periodTemplate: "{start} hadi {end}",
    noOutlooksYet: "Hakuna mitazamo iliyotengenezwa bado.",
    totalWoredasTemplate: "Woreda {count} zinafuatiliwa",
    hazardPictureTitle: "Picha ya Hatari ya Eneo",
    highestRiskTitle: "Woreda Zenye Hatari Kubwa Zaidi",
    noHighestRisk: "Hakuna woreda iliyo juu ya kiwango cha angalizo kwa sasa.",
    changesTitle: "Mabadiliko Tangu Wiki Iliyopita",
    noChanges:
      "Hakuna woreda iliyobadilisha kiwango cha hatari au kutoka nje ya kiwango chake cha kawaida cha mvua/mimea wiki hii.",
    methodCaveatsTitle: "Kumbuka: Mabadiliko ya Data/Mbinu Yalitokea Katika Kipindi Hiki",
    levelChangeTemplate: "{region}: {from} → {to}",
    anomalyShiftTemplate: "{region} ({variable}): {from} → {to}",
    rainfallVariableLabel: "mvua",
    ndviVariableLabel: "mimea",
    healthRisksTitle: "Hatari za Kiafya Zinazotarajiwa",
    noHealthRisks: "Hakuna hatari za kiafya zinazotarajiwa kwenye kumbukumbu.",
    citedRulesTemplate: "Imetajwa: {codes}",
    actionsTitle: "Hatua Zinazopendekezwa za Maandalizi",
    noActions: "Hakuna hatua mahususi za maandalizi zilizofunguliwa wiki hii.",
    dataVintageTitle: "Vyanzo vya Data na Umri Wake",
    uncertaintyNote:
      "Mtazamo huu ni muhtasari wa data iliyoko kwenye kumbukumbu — tazama vyanzo na umri wake hapo juu ili kupima jinsi kila takwimu ilivyo ya sasa.",
    formatTabsTitle: "Miundo",
  },
  publicOutlook: {
    notFound: "Mtazamo huu haukupatikana au haujachapishwa.",
    printLabel: "Chapisha",
    officialLabel: "Mtazamo Rasmi",
    publishedOn: "Imechapishwa",
    approvedByLabel: "Imeidhinishwa na",
    generatedBy: "Imetengenezwa na",
    periodTemplate: "Kipindi cha ripoti: {start} hadi {end}",
  },
  publicOutlooks: {
    title: "Mitazamo ya Kila Wiki ya Tabianchi-Afya",
    scopeBadge: "Eneo la Somali, Ethiopia",
    subtitle:
      "Majarida yaliyochapishwa yanayofupisha picha ya hatari ya tabianchi-afya katika Eneo la Somali nchini Ethiopia. Wilaya za majaribio za Kenya, Uganda na Afrika Kusini hazijajumuishwa.",
    emptyTitle: "Hakuna mitazamo iliyochapishwa bado",
    emptyBody: "Jarida la kwanza litakaloidhinishwa litaonekana hapa.",
    periodTemplate: "{start} hadi {end}",
    publishedOnLabel: "Imechapishwa",
    approvedByRoleTemplate: "Imeidhinishwa na: {role}",
    readMoreCta: "Soma jarida kamili →",
    backLink: "Rudi Mwanzo",
  },
  auth: {
    title: "Ingia kwenye Degdeg",
    emailLabel: "Barua pepe",
    emailPlaceholder: "wewe@mfano.com",
    sendLink: "Tuma kiungo cha kuingia",
    sending: "Inatuma...",
    checkEmail: "Angalia barua pepe yako — tumekutumia kiungo cha kuingia.",
    inviteOnly: "Ufikiaji ni kwa mwaliko pekee. Ukihitaji ufikiaji, omba mwaliko kutoka kwa timu ya Degdeg.",
    noAccount: "Hakuna akaunti inayotumika kwa barua pepe hii. Ikiwa ulialikwa, fungua kwanza kiungo kilicho katika barua pepe ya mwaliko. Vinginevyo, omba mwaliko kutoka kwa timu ya Degdeg.",
    inviteLinkFailed: "Kiungo hiki cha mwaliko kimeisha muda au kimeshatumika. Jaribu kuingia kwa barua pepe yako hapa chini. Isipofanya kazi, omba mwaliko mpya.",
    signIn: "Ingia",
    signOut: "Toka",
    roles: {
      admin: "Msimamizi",
      health_officer: "Afisa Afya",
      drm: "Afisa DRM",
      viewer: "Mtazamaji",
    },
  },
  nav: {
    dashboard: "Dashibodi",
    advisor: "Mshauri",
    advisories: "Ushauri",
    outlook: "Mtazamo wa Wiki",
    admin: "Usimamizi",
    reviewQueue: "Foleni ya Mapitio",
    aiLogs: "Kumbukumbu za AI",
    actions: "Hatua",
    alerts: "Tahadhari",
    outcomes: "Matokeo",
    frameworks: "Mifumo",
  },
  accessDenied: {
    title: "Ufikiaji Umekataliwa",
    message: "Akaunti yako haina ruhusa ya kutazama ukurasa huu.",
    backLink: "Rudi kwenye Dashibodi",
  },
};

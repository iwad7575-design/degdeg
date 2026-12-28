import type { RainySeasonId } from "@/lib/data-sources/seasonRainfall";
import { mergeWithEnglishFallback } from "./fallback";
import { swOverrides } from "./dictionaries.sw";

/**
 * A locale may supply any subset of the dictionary; whatever it omits falls
 * back to English (see mergeWithEnglishFallback). Arrays are all-or-nothing
 * -- a half-translated ordered list, read in order, is worse than a wholly
 * English one.
 */
export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends string
    ? string
    : T[K] extends readonly unknown[]
      ? T[K]
      : DeepPartial<T[K]>;
};

export const LANGUAGES = ["so", "en", "sw"] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = "en";

/**
 * Each language labelled in its OWN language, never translated into the
 * active one -- a Kiswahili reader looking for their language should find
 * "Kiswahili" whatever the interface currently says. Deliberately a module
 * constant rather than a per-dictionary field for that reason.
 */
export const LANGUAGE_LABELS: Record<Language, string> = {
  en: "English",
  so: "Soomaali",
  sw: "Kiswahili",
};

/**
 * BCP 47 tag per language, for Intl and for <html lang>. "sw-KE" rather than
 * bare "sw" per the regional convention for an East African audience. Every Intl call in lib/i18n/formatDate.ts also pins an explicit
 * timeZone -- see the React #418 note there; a new locale is exactly where
 * an unpinned zone would reintroduce that hydration mismatch.
 */
export const INTL_LOCALE: Record<Language, string> = {
  en: "en",
  so: "so",
  sw: "sw-KE",
};

/**
 * Languages that DATABASE content is actually stored in. Advisories,
 * outlooks and region names carry only name_so/name_en columns -- there is no
 * Swahili column and no live translation, by explicit instruction. A
 * Kiswahili interface therefore shows that content in English. Where the
 * content is AI-GENERATED, the page additionally shows
 * Dictionary.aiContentEnglishNote so the reader knows why it is not in their
 * language, rather than silently getting English.
 */
export type ContentLanguage = "so" | "en";
export function contentLanguage(lang: Language): ContentLanguage {
  return lang === "so" ? "so" : "en";
}

/** True when the interface language has no stored content of its own, so any DB/AI text on the page is English. */
export function showsEnglishContentNote(lang: Language): boolean {
  return lang === "sw";
}

export type Dictionary = {
  appName: string;
  tagline: string;
  /** Accessible name for the language selector. The option labels themselves come from LANGUAGE_LABELS, not from here. */
  languageToggle: { controlLabel: string };
  /** Shown beside AI-generated text (hazard reasoning, advisories, outlooks) when the interface language has none of its own -- see showsEnglishContentNote. */
  aiContentEnglishNote: string;
  map: {
    legendTitle: string;
    legendWhoLink: string;
    loading: string;
    noData: string;
    /** "{time}" is replaced with a formatted relative/absolute timestamp. */
    dataAsOfTemplate: string;
    /**
     * The BARE unit noun per regions.country_iso3, for the hover tooltip's
     * "<Name> · <unit>" line. Deliberately a separate map from
     * panel.titleByCountry rather than that phrase with " Detail" stripped
     * off: Somali inflects the noun between the two positions (standalone
     * "Degmo" vs. genitive "Degmada" inside "Faahfaahinta Degmada"), so each
     * language needs both forms written out, not one derived from the other.
     * Same country-not-level keying rationale as panel.titleByCountry.
     */
    unitNameByCountry: Record<string, string>;
    /** Used for any country_iso3 with no entry in unitNameByCountry -- generic, never "Woreda". */
    unitNameFallback: string;
    /** Shown over the map when hazard levels failed to load. Must never read as "no hazard". */
    /** Notice when the latest daily run failed for most districts. "{date}" is the day most displayed levels come from. */
    runFailedTodayTemplate: string;
    /** The same, shown after midnight, when that run was yesterday's. */
    runFailedTemplate: string;
    loadErrorTitle: string;
    loadErrorBody: string;
    loadErrorRetry: string;
  };
  /** Badges for readings past the limits in lib/data-sources/freshness.ts. "{days}" -> whole days. */
  freshness: {
    staleTemplate: string;
    expiredTemplate: string;
    staleForecastTemplate: string;
    expiredForecastTemplate: string;
  };
  /** Shown with a level when a newer assessment is waiting for review or was rejected (lib/heldAssessments.ts). */
  heldUpdate: {
    pending: string;
    rejected: string;
    /** "{date}" is the date of the level being shown. */
    lastPublishedTemplate: string;
    /** Above the health impacts, which come from the same older assessment. */
    healthImpactsNote: string;
  };
  /** Section N, Phases 5-6: the seven-layer map control + per-layer legends. */
  mapLayers: {
    controlLabel: string;
    layerNames: Record<
      "risk" | "drought" | "flood" | "rainfall_anomaly" | "ndvi" | "cdi" | "glofas",
      string
    >;
    observedBadge: string;
    forecastBadge: string;
    /** Static description for the combined risk layer (drought + flood together). */
    riskVintageNote: string;
    /** Static description for the drought layer specifically -- Open-Meteo forecast plus CDI/CHIRPS/NDVI observed evidence. */
    droughtVintageNote: string;
    /** Static description for the flood layer specifically -- Open-Meteo forecast plus GloFAS river discharge for riverine woredas. Kept distinct from droughtVintageNote since flood's actual source mix is different (no CDI/CHIRPS/NDVI; GloFAS instead). States "Ethiopia only" outright: HydroRIVERS riverine tagging (scripts/gis/tag_riverine_woredas.py) has only ever been run over Ethiopia's woredas, so GloFAS structurally contributes nothing for the partner-country regions, and on a four-country map that limit has to be visible rather than inferred. */
    floodVintageNote: string;
    /** "{start}"/"{end}" -> formatted pentad dates. */
    chirpsVintageTemplate: string;
    /** "{start}"/"{end}" -> formatted dekad dates; "{status}" -> interimLabel/revisedLabel. */
    ndviVintageTemplate: string;
    interimLabel: string;
    revisedLabel: string;
    /** "{start}" -> formatted dekad-start date. The 3-13 week lag is a stated property of ICPAC's real publish cadence (see docs/data-sources.md), not computed per-reading. */
    cdiVintageTemplate: string;
    /** "{date}" -> formatted valid-date. */
    glofasVintageTemplate: string;
    glofasInterimCaption: string;
    rainPctIgnoredLabel: string;
    rainPctUnreliableCaption: string;
    units: {
      rainfallAnomaly: string;
      ndvi: string;
      cdi: string;
      glofas: string;
    };
    /** Short inline suffixes for a specific number (map hover tooltip), distinct from the fuller `units` labels used in the legend. */
    unitsShort: {
      rainfallAnomaly: string;
      ndvi: string;
      glofas: string;
    };
    /** The ONE shared term for "measured but unusable or missing" everywhere on the map (hazard layers' "none" state, an EO reading that's missing or plausibility-excluded) -- never a layer-specific variant. */
    noUsableData: string;
    /** The ONE shared term for "this layer structurally does not apply to this woreda" (e.g. GloFAS on a non-riverine woreda) -- never a layer-specific variant. Reused for "this source doesn't cover this country" (e.g. ICPAC/South Africa). */
    notApplicable: string;
    /** Legend entry label for the hatched overlay on regions with rules_status = 'pending_codesign' -- shown regardless of activeLayer. */
    pendingCodesignLabel: string;
    cdiClassLabels: Record<
      "none" | "watch" | "warning" | "alert" | "partial_recovery" | "full_recovery",
      string
    >;
    /** Each bucket array has exactly 5 labels, lowest to highest, matching lib/map-layers.ts's bucket boundaries. */
    chirpsBucketLabels: [string, string, string, string, string];
    ndviBucketLabels: [string, string, string, string, string];
    glofasBucketLabels: [string, string, string, string, string];
  };
  /** Multi-country demo layer's map country selector (All/Ethiopia/Kenya/Uganda/South Africa). See regions.country_iso3. */
  countrySelector: {
    controlLabel: string;
    all: string;
    ETH: string;
    KEN: string;
    UGA: string;
    ZAF: string;
    /** Coverage note beside the selector. "{count}" -> distinct countries in `regions`, computed, never hardcoded. Names Ethiopia as the only operational one so the selector can't be read as "hazard levels for four countries". */
    coverageNoteTemplate: string;
  };
  hazard: {
    drought: string;
    flood: string;
  };
  level: {
    low: string;
    watch: string;
    warning: string;
    emergency: string;
    none: string;
  };
  panel: {
    /**
     * Panel subtitle, keyed by regions.country_iso3 -- each country's own
     * term for the administrative unit these regions actually
     * are (Ethiopia woreda, Kenya county, Uganda district, South Africa
     * district municipality), rather than calling every one of them a
     * woreda.
     *
     * Keyed on the COUNTRY, not on regions.level, because level can't decide
     * it on its own: 'admin2' is a District in Uganda and a District
     * Municipality in South Africa. A country holding regions at two
     * different tiers at once would need admin_level as a second key; none
     * does today, and titleFallback covers any country not listed here
     * rather than silently mislabelling its regions.
     */
    titleByCountry: Record<string, string>;
    /** Used for any country_iso3 with no entry in titleByCountry -- deliberately generic, never "Woreda". */
    titleFallback: string;
    currentLevels: string;
    rainfallTitle: string;
    rainfallUnit: string;
    healthImpactsTitle: string;
    noHealthImpacts: string;
    /** Readiness checklists at watch (components/dashboard/PrepareChecklists.tsx). */
    prepareTitle: string;
    prepareIntro: string;
    prepareHeldNote: string;
    prepareReviewedTemplate: string;
    prepareBureauPendingTemplate: string;
    prepareBureauReviewedTemplate: string;
    windowLabel: string;
    /** "{conditions}" -> a comma-separated list from assumedConditions. Shown on a health risk whose rule needs something nobody has checked. */
    assumedTemplate: string;
    /** Keyed by the condition names in impact_rules.condition. */
    assumedConditions: Record<string, string>;
    weeksFromNow: string;
    close: string;
    confidence: string;
    aiReasoningLabel: string;
    floodLimitedDataQualifier: string;
    lowConfidenceQualifier: string;
    /** "{date}" is replaced with the formatted dekad start date (e.g. "1 June 2026") of the ICPAC CDI reading actually cited by this assessment. */
    icpacDekadTemplate: string;
    /** "{mm}" is replaced with the observed rainfall in mm for the CHIRPS pentad actually cited by this assessment. */
    chirpsObservedTemplate: string;
    /** "{start}"/"{end}" are the formatted pentad start/end dates. */
    chirpsPeriodTemplate: string;
    /** "{pct}" is replaced with a signed percentage, e.g. "+18%" or "-28%". */
    chirpsAnomalyTemplate: string;
    chirpsAnomalyUnavailable: string;
    /** Follow the millimetres when the normal is too small for a percentage, or nearly so (lib/data-sources/rainfallNormal.ts). */
    rainPctIgnored: string;
    rainPctUnreliable: string;
    /** "{season}" is one of rainySeasons, "{pct}" has no percent sign. */
    lastSeasonTemplate: string;
    rainySeasons: Record<RainySeasonId, string>;
    /** "{pct}" is replaced with the NDVI percent-of-2012-2021-mean, e.g. "78". */
    ndviObservedTemplate: string;
    /** "{value}" is replaced with the raw NDVI value, e.g. "0.23". */
    ndviRawValueTemplate: string;
    /** Small status tag shown next to an NDVI reading published within the last ~30 days, before FEWS NET's revision pass has settled it. */
    ndviInterimTag: string;
    /** Small status tag shown once a later ingest run confirmed FEWS NET's revised value for this dekad. */
    ndviRevisedTag: string;
    /** "{class}" is replaced with the return-period class label (e.g. "between the 2- and 5-year threshold"). */
    glofasReturnPeriodTemplate: string;
    /** "{date}" is the forecast's valid date. */
    glofasValidDateTemplate: string;
    glofasClassBelow2yr: string;
    glofasClass2yr5yr: string;
    glofasClass5yr20yr: string;
    glofasClassAbove20yr: string;
    /** "{cms}" is the raw discharge; "{ratio}" is replaced with the rendered glofasInterimRatioTemplate (or empty string when no long-term average is available). Shown only until return-period thresholds are computed. */
    glofasInterimTemplate: string;
    /** "{ratio}" is a decimal multiple, e.g. "1.9". */
    glofasInterimRatioTemplate: string;
    /** Shown instead of the current-levels/AI-reasoning/health-impact-cards sections for a region whose rules_status is 'pending_codesign' -- see regions.rules_status. Data layers are still shown below this note. */
    pendingCodesignNote: string;
    /** Heading for the raw-data-layers section shown for a pending_codesign region. */
    dataLayersTitle: string;
    /** "{time}" -> formatDateTime. Shown next to the rainfall sparkline for a pending_codesign region only -- these are fed by a single designated cron invocation (see app/api/ingest/forecast/route.ts's includeInternational param), so a failed run leaves them showing an older forecast; this makes that visible rather than silent. */
    forecastAsOfTemplate: string;
  };
  admin: {
    title: string;
    subtitle: string;
    formRegion: string;
    formHazard: string;
    formLevel: string;
    formValidFrom: string;
    formValidTo: string;
    formReasoning: string;
    formReasoningPlaceholder: string;
    submit: string;
    submitting: string;
    success: string;
    currentStateTitle: string;
    tableRegion: string;
    tableHazard: string;
    tableLevel: string;
    tableSource: string;
    tableValidFrom: string;
    tableNeedsReview: string;
    tableDecision: string;
    decisionConfirmed: string;
    decisionRejected: string;
    /** A newer assessment replaced this one before anyone reviewed it. Not a judgement about whether it was right. */
    decisionSuperseded: string;
    needsReviewTitle: string;
    needsReviewEmpty: string;
    confirmSelected: string;
    confirmAction: string;
    confirming: string;
    rejectAction: string;
    rejecting: string;
    selectRow: string;
    reviewConfirmedMessage: string;
    reviewRejectedMessage: string;
    staleForecastFlag: string;
    staleForecastNote: string;
    loadError: string;
    /** Shown above the review list when the details of what confirming publishes are missing. The Confirm buttons are off then. */
    detailsLoadError: string;
    dataUsedTitle: string;
    dataNotUsedTitle: string;
    noSources: string;
    openMeteoName: string;
    /** "{mm}" is the total over the 14-day forecast. */
    forecastRainTemplate: string;
    readingAgeTemplate: string;
    forecastAgeTemplate: string;
    risksTitle: string;
    noRisks: string;
    /** On an emergency-level health risk, which confirming the hazard does not publish. */
    emergencyRiskStaysHidden: string;
    /** On a rule cited before rule conditions were checked. */
    ruleNotChecked: string;
  };
  reviewQueue: {
    title: string;
    subtitle: string;
    filterStage: string;
    filterAllStages: string;
    filterDate: string;
    interpret: string;
    anticipate: string;
    advisor: string;
    advisory: string;
    outlook: string;
    tableStage: string;
    tableRegion: string;
    tableReason: string;
    tableTimestamp: string;
    tableStatus: string;
    viewPayload: string;
    hidePayload: string;
    resolveAction: string;
    dismissAction: string;
    statusPending: string;
    statusResolved: string;
    statusDismissed: string;
    supersededReason: string;
    /** "{count}" is how many decided items are listed. */
    decidedLimitNote: string;
    empty: string;
    resolvedMessage: string;
    dismissedMessage: string;
  };
  aiLogs: {
    title: string;
    subtitle: string;
    filterStage: string;
    filterAllStages: string;
    filterRegion: string;
    filterAllRegions: string;
    filterResult: string;
    filterAllResults: string;
    filterDate: string;
    applyFilters: string;
    tableStage: string;
    tableRegion: string;
    tableModel: string;
    tableTimestamp: string;
    tableResult: string;
    viewDetail: string;
    empty: string;
    resultValid: string;
    resultInvalid: string;
    resultRetryValid: string;
    resultRetryInvalid: string;
    resultEscalated: string;
    resultRefusedNoSources: string;
    resultRefusedDosingQuestion: string;
    detailTitle: string;
    detailPrompt: string;
    detailRawResponse: string;
    detailError: string;
    detailNoRawResponse: string;
    detailNoError: string;
    backToList: string;
    pagePrev: string;
    pageNext: string;
    /** "{page}" and "{total}" are replaced with numbers. */
    pageInfoTemplate: string;
  };
  recommendedActions: {
    title: string;
    empty: string;
    responsibleActorLabel: string;
    timeframeLabel: string;
    unspecified: string;
    ruleLabel: string;
    adminTitle: string;
    adminSubtitle: string;
    adminResponsibleActorPlaceholder: string;
    adminTimeframePlaceholder: string;
    adminMinLevelLabel: string;
    adminMinLevelAny: string;
    adminSourceLabel: string;
    adminProvenanceRulesTable: string;
    adminProvenanceSop: string;
    adminSave: string;
    adminSaving: string;
    adminSaved: string;
  };
  alerts: {
    title: string;
    subtitle: string;
    /** One-line EW4All Pillar 4 / WHO Module 5 framing, shown under the subtitle. Links to /frameworks. */
    frameworkFraming: string;
    filterStatus: string;
    filterAllStatuses: string;
    filterLevel: string;
    filterAllLevels: string;
    filterWoreda: string;
    filterAllWoredas: string;
    filterDate: string;
    applyFilters: string;
    tableWoreda: string;
    tableRisk: string;
    tableLevel: string;
    tableWindow: string;
    tableStatus: string;
    tableAge: string;
    empty: string;
    viewDetail: string;
    ageJustNow: string;
    /** "{hours}" replaced with a number. */
    ageHoursTemplate: string;
    /** "{days}" replaced with a number. */
    ageDaysTemplate: string;
    statusCreated: string;
    statusSent: string;
    statusReceived: string;
    statusAcknowledged: string;
    statusActionTaken: string;
    statusOutcomeRecorded: string;
    createAlertAction: string;
    creatingAlert: string;
    createAlertSuccess: string;
    detailTitle: string;
    detailBackToList: string;
    detailNoChannelNotice: string;
    detailTimelineTitle: string;
    detailLinkedRiskTitle: string;
    detailRecommendedActionsTitle: string;
    detailAcknowledgeAction: string;
    detailAcknowledging: string;
    detailAcknowledged: string;
    detailRecordActionTaken: string;
    detailRecordingActionTaken: string;
    detailActionTakenRecorded: string;
    detailCommentLabel: string;
    detailCommentPlaceholder: string;
    detailLinkRecommendedActionLabel: string;
    detailLinkRecommendedActionNone: string;
    detailRecordOutcome: string;
    detailRecordingOutcome: string;
    detailOutcomeRecorded: string;
    detailOutcomePlaceholder: string;
    detailEventActorTemplate: string;
  };
  outcomes: {
    title: string;
    subtitle: string;
    formTitle: string;
    formRegion: string;
    formDisease: string;
    formDiseasePlaceholder: string;
    formPeriodStart: string;
    formPeriodEnd: string;
    formCaseCount: string;
    formAdmissionCount: string;
    formDeathCount: string;
    formConfirmed: string;
    formConfirmedUnspecified: string;
    formConfirmedYes: string;
    formConfirmedNo: string;
    formConfirmationBasis: string;
    formConfirmationBasisPlaceholder: string;
    formDataSource: string;
    formDataSourcePlaceholder: string;
    formSourceReference: string;
    formReportedAt: string;
    formNotes: string;
    submit: string;
    submitting: string;
    success: string;
    csvImportTitle: string;
    csvImportHint: string;
    csvImportPlaceholder: string;
    csvImportSubmit: string;
    csvImportSubmitting: string;
    /** "{count}" replaced with a number. */
    csvImportSuccessTemplate: string;
    /** "{count}" replaced with a number. */
    csvImportSkippedTemplate: string;
    tableTitle: string;
    filterRegion: string;
    filterAllRegions: string;
    filterDisease: string;
    filterDiseasePlaceholder: string;
    filterDate: string;
    applyFilters: string;
    tableWoreda: string;
    tableDisease: string;
    tablePeriod: string;
    tableCases: string;
    tableAdmissions: string;
    tableDeaths: string;
    tableConfirmed: string;
    tableSource: string;
    tableEnteredAt: string;
    empty: string;
    unspecified: string;
  };
  advisor: {
    title: string;
    disclaimer: string;
    placeholder: string;
    send: string;
    sending: string;
    emptyState: string;
    exampleQuestions: string[];
    sourcesLabel: string;
    errorMessage: string;
    /** The advisor's AI provider failed, whatever the reason. */
    unavailableMessage: string;
  };
  advisories: {
    title: string;
    subtitle: string;
    /** One-line EW4All Pillar 3 framing, shown under the subtitle. Links to /frameworks. */
    frameworkFraming: string;
    selectRegion: string;
    selectRegionPlaceholder: string;
    generate: string;
    generating: string;
    regenerate: string;
    noData: string;
    escalated: string;
    /** Shown when Generate is attempted for a region whose rules_status is 'pending_codesign' -- the server refuses, this is the message explaining why. */
    rulesPendingCodesign: string;
    errorMessage: string;
    formatWhatsapp: string;
    formatRadio: string;
    formatMemo: string;
    draftBadge: string;
    publishedBadge: string;
    draftBanner: string;
    publishedBanner: string;
    approverNameLabel: string;
    approverNamePlaceholder: string;
    approveButton: string;
    approving: string;
    approveSuccess: string;
    viewPublicPage: string;
    copyLink: string;
    linkCopied: string;
    generateAdminOnly: string;
    approveWrongRegion: string;
    noRegionAssigned: string;
  };
  publicAdvisory: {
    draftNotice: string;
    notFound: string;
    switchLanguage: string;
    generatedBy: string;
    publishedOn: string;
    officialLabel: string;
    approvedByLabel: string;
    printLabel: string;
  };
  /** Section K: the weekly Climate-Health Outlook (/outlook list+generate, /o/[id] public share page). */
  outlook: {
    title: string;
    /** Scope chip beside the outlook title. The bulletin is generated from hazard_states, which only ever has rows for Ethiopia (see the rules_status gate), so the page states its own limit rather than letting a four-country platform imply four-country coverage. */
    scopeBadge: string;
    subtitle: string;
    generate: string;
    generating: string;
    /** Shown when a bulletin for the current period already exists -- generation is idempotent-per-week, not silently overwritten. */
    alreadyExists: string;
    noData: string;
    escalated: string;
    errorMessage: string;
    draftBanner: string;
    publishedBanner: string;
    approverNameLabel: string;
    approverNamePlaceholder: string;
    approveButton: string;
    approving: string;
    approveSuccess: string;
    viewPublicPage: string;
    copyLink: string;
    linkCopied: string;
    generateAdminOnly: string;
    listTitle: string;
    /** "{start}"/"{end}" -> formatted dates. */
    periodTemplate: string;
    noOutlooksYet: string;
    /** "{count}" -> total woredas monitored. */
    totalWoredasTemplate: string;
    hazardPictureTitle: string;
    highestRiskTitle: string;
    noHighestRisk: string;
    changesTitle: string;
    noChanges: string;
    methodCaveatsTitle: string;
    /** "{region}"/"{from}"/"{to}" -> woreda name and the two level labels. */
    levelChangeTemplate: string;
    /** "{region}"/"{variable}"/"{from}"/"{to}". */
    anomalyShiftTemplate: string;
    rainfallVariableLabel: string;
    ndviVariableLabel: string;
    healthRisksTitle: string;
    noHealthRisks: string;
    /** "{codes}" -> comma-joined rule codes. */
    citedRulesTemplate: string;
    actionsTitle: string;
    noActions: string;
    dataVintageTitle: string;
    uncertaintyNote: string;
    formatTabsTitle: string;
  };
  publicOutlook: {
    notFound: string;
    printLabel: string;
    officialLabel: string;
    publishedOn: string;
    approvedByLabel: string;
    generatedBy: string;
    /** "{start}"/"{end}" -> formatted dates. */
    periodTemplate: string;
  };
  /** The public /outlooks listing -- approved+published bulletins only, readable anonymously. */
  publicOutlooks: {
    title: string;
    /** Same scope chip as outlook.scopeBadge, on the public listing. */
    scopeBadge: string;
    subtitle: string;
    emptyTitle: string;
    emptyBody: string;
    /** "{start}"/"{end}" -> formatted dates, same shape as publicOutlook.periodTemplate. */
    periodTemplate: string;
    publishedOnLabel: string;
    /** "{role}" -> the localized role label (t.auth.roles.*) -- deliberately the approver's role, not their name, on this listing page. */
    approvedByRoleTemplate: string;
    readMoreCta: string;
    backLink: string;
  };
  auth: {
    title: string;
    emailLabel: string;
    emailPlaceholder: string;
    sendLink: string;
    sending: string;
    checkEmail: string;
    inviteOnly: string;
    /** The address has no account, or was invited but the invitation was never opened. */
    noAccount: string;
    /** After following an invitation link that no longer works. */
    inviteLinkFailed: string;
    signIn: string;
    signOut: string;
    roles: { admin: string; health_officer: string; drm: string; viewer: string };
  };
  nav: {
    dashboard: string;
    advisor: string;
    advisories: string;
    outlook: string;
    admin: string;
    reviewQueue: string;
    aiLogs: string;
    actions: string;
    alerts: string;
    outcomes: string;
    frameworks: string;
  };
  accessDenied: {
    title: string;
    message: string;
    backLink: string;
  };
};

const so: Dictionary = {
  appName: "Degdeg",
  // TODO(so): translator review -- new positioning line, replaces the Somali-Region-only tagline.
  tagline: "Ogeysiis hore ee caafimaadka-cimilada ee Bariga iyo Koonfurta Afrika",
  languageToggle: { controlLabel: "Dooro luqadda" },
  aiContentEnglishNote: "Qoraalkan waxaa soo saaray AI, waxaana lagu soo bandhigay Ingiriisi.",
  map: {
    legendTitle: "Heerka Khatarta",
    legendWhoLink: "Heerar la jaanqaadi kara WHO",
    loading: "Khariidadda ayaa soo shubanaysa...",
    noData: "Xog la isticmaali karo lama helin",
    dataAsOfTemplate: "Xogta waa ilaa {time}",
    unitNameByCountry: {
      ETH: "Degmo",
      KEN: "Gobol",
      UGA: "Degmo",
      ZAF: "Degmada Maamulka",
    },
    unitNameFallback: "Deegaan",
    runFailedTodayTemplate: "Cusboonaysiinta maanta ma dhammaystirmin. Heerarka la muujiyay waa kuwii {date}.", // TODO(so): translator review
    runFailedTemplate: "Cusboonaysiintii ugu dambaysay ma dhammaystirmin. Heerarka la muujiyay waa kuwii {date}.", // TODO(so): translator review
    loadErrorTitle: "Heerarka khatarta lama soo dejin karin",
    loadErrorBody: "Hadda lama muujin karo heerarka khatarta. Taasi macnaheedu maaha in aanay khatar jirin.",
    loadErrorRetry: "Isku day mar kale",
  },
  freshness: {
    staleTemplate: "Xog duug ah: {days} maalmood",
    expiredTemplate: "Xog waqtigeedii dhaafay: {days} maalmood, qiimaynta laguma isticmaalo",
    staleForecastTemplate: "Saadaal duug ah (maalmaha ka soo wareegay taariikhdeeda: {days})",
    expiredForecastTemplate: "Saadaal waqtigeedii dhaaftay (maalmaha ka soo wareegay: {days}), qiimaynta laguma isticmaalo",
  },
  // TODO(so): translator review -- new strings.
  heldUpdate: {
    pending: "Cusboonaysiin sugaysa dib-u-eegis",
    rejected: "Cusboonaysiintii ugu dambaysay lama ansixin",
    lastPublishedTemplate: "Heerkii ugu dambeeyay ee la daabacay: {date}",
    healthImpactsNote: "Waxay ka yimaadeen qiimayntii ugu dambaysay ee la daabacay. Waxaa jirta qiimayn ka cusub oo aan halkan lagu muujin.",
  },
  mapLayers: {
    controlLabel: "Lakabka Khariidadda",
    layerNames: {
      risk: "Khatarta Caafimaadka-Cimilada",
      drought: "Heerka Abaarta",
      flood: "Heerka Daadka",
      rainfall_anomaly: "Kalabar Roobka",
      ndvi: "Xaalada Dhirta",
      cdi: "Tilmaanta Abaarta (ICPAC)",
      glofas: "Qulqulka Webiga (GloFAS)",
    },
    observedBadge: "La arkay",
    forecastBadge: "La saadaaliyay",
    riskVintageNote: "Qiimaynta AI — waxay isku daraysaa qiimaynta abaarta iyo daadka",
    droughtVintageNote: "Qiimaynta AI — saadaasha 14-ka maalmood ee Open-Meteo oo lala tashaday CDI/CHIRPS/NDVI marka la heli karo",
    floodVintageNote: "Qiimaynta AI — saadaasha roobka ee Open-Meteo, degmooyinka webiga ku yaal (Itoobiya kaliya) waxaa lagu daraa qulqulka webiga GloFAS",
    chirpsVintageTemplate: "CHIRPS oo la arkay, pentad {start}–{end}",
    ndviVintageTemplate: "FEWS NET eVIIRS oo la arkay, dekad {start}–{end} ({status})",
    interimLabel: "ku meel gaar ah",
    revisedLabel: "la dib u eegay",
    cdiVintageTemplate: "ICPAC dekad {start} — waxaa la daabacaa 3–13 toddobaad gadaal marka",
    glofasVintageTemplate: "Saadaasha GloFAS ee {date} (+24 saac horusocod)",
    glofasInterimCaption: "Marka loo eego celceliska muddada dheer — heerarka soo noqnoqoshada wali lama xisaabin",
    rainPctIgnoredLabel: "Caadigu waa in ka yar 3 mm 5-tii maalmoodba: boqolley ma jirto", // TODO(so): translator review
    rainPctUnreliableCaption: "Meelaha caadigu yahay 3–5 mm 5-tii maalmoodba, boqolleyda lama isku halleyn karo", // TODO(so): translator review
    units: {
      rainfallAnomaly: "% celceliska caadiga ah",
      ndvi: "% celceliska",
      cdi: "heer 0–14",
      glofas: "× celceliska muddada dheer",
    },
    unitsShort: {
      rainfallAnomaly: "%",
      ndvi: "%",
      glofas: "×",
    },
    noUsableData: "Xog la isticmaali karo lama helin",
    notApplicable: "Ma khusayso",
    pendingCodesignLabel: "Xeerar oo weli lama heshiin dowladda dhexe",
    cdiClassLabels: {
      none: "Wax abaar ah lama arkin",
      watch: "La socod",
      warning: "Digniin",
      alert: "Gaadhay heer sare",
      partial_recovery: "Kabasho qayb ah",
      full_recovery: "Kabasho buuxda",
    },
    chirpsBucketLabels: [
      "Aad u yar (≤-50%)",
      "Ka hooseysa caadiga (-50% ilaa -20%)",
      "Caadi ah (-20% ilaa +20%)",
      "Ka sarreysa caadiga (+20% ilaa +50%)",
      "Aad uga sarreysa caadiga (≥+50%)",
    ],
    ndviBucketLabels: [
      "Aad uga hooseysa caadiga (<70%)",
      "Ka hooseysa caadiga (70–90%)",
      "Caadi ah (90–110%)",
      "Ka sarreysa caadiga (110–130%)",
      "Aad uga sarreysa caadiga (≥130%)",
    ],
    glofasBucketLabels: [
      "Aad ka hooseysa celceliska (<0.5×)",
      "Ka hooseysa celceliska (0.5–1×)",
      "Ku dhow ama ka sarreeya celceliska (1–2×)",
      "Kor u kacay (2–5×)",
      "Aad u sarreeya (≥5×)",
    ],
  },
  countrySelector: {
    controlLabel: "Dooro dal",
    all: "Dhammaan",
    ETH: "Itoobiya",
    KEN: "Kenya",
    UGA: "Uganda",
    ZAF: "Koonfur Afrika",
    // TODO(so): translator review -- new string.
    coverageNoteTemplate: "{count} dal · Itoobiya waa hawlgal",
  },
  hazard: {
    drought: "Abaar",
    flood: "Daad",
  },
  level: {
    low: "Hooseysa",
    watch: "Digniin",
    warning: "Digniin Sare",
    emergency: "Xaalad Degdeg ah",
    none: "Xog la isticmaali karo lama helin",
  },
  panel: {
    titleByCountry: {
      ETH: "Faahfaahinta Degmada",
      KEN: "Faahfaahinta Gobolka",
      UGA: "Faahfaahinta Degmada",
      ZAF: "Faahfaahinta Degmada Maamulka",
    },
    titleFallback: "Faahfaahinta Deegaanka",
    currentLevels: "Heerarka Khatarta Hadda",
    rainfallTitle: "Roobka 14 Maalmood ee Soo Socda",
    rainfallUnit: "mm",
    healthImpactsTitle: "Saameynta Caafimaadka la Filayo",
    noHealthImpacts: "Wax saameyn caafimaad oo la filayo lama diiwaangelin.",
    // TODO(so): translator review -- new strings.
    prepareTitle: "Diyaargarow",
    prepareIntro: "Tallaabooyin diyaargarow oo loogu talagalay heerka “Digniin” (jaalle). Ma aha saadaal cudur.",
    prepareHeldNote: "Waxay ku salaysan yihiin heerkii ugu dambeeyay ee la daabacay. Waxaa jirta qiimayn ka cusub oo aan halkan lagu muujin.",
    prepareReviewedTemplate: "Waxaa dib u eegay {name}, {date}", // TODO(so): translator review
    // English on purpose until the health bureau's Somali name is confirmed.
    prepareBureauPendingTemplate: "v{version} — pending Regional Health Bureau review",
    prepareBureauReviewedTemplate: "v{version} — reviewed by the Regional Health Bureau, {date}",
    windowLabel: "Muddo la filayo",
    // TODO(so): translator review -- new strings.
    assumedTemplate: "Waa la malaynayaa, lama hubin: {conditions}",
    assumedConditions: {
      displacement: "dad barakacay",
      migration: "guuritaanka xoolo-dhaqatada",
      livestock_stress: "xoolo xaaladdoodu liidato",
      facility_in_catchment: "xarun caafimaad oo ku taalla aagga daadku saameeyay",
      inundation: "dhul biyo qariyeen",
      heatwave: "kulayl aad u daran",
    },
    weeksFromNow: "toddobaad",
    close: "Xir",
    confidence: "Kalsoonida AI",
    aiReasoningLabel: "Sababta AI",
    floodLimitedDataQualifier: "Xog xaddidan — waxay ku salaysan tahay roobka maxalliga ah oo keliya",
    lowConfidenceQualifier: "Kalsooni hooseysa — xog xaddidan",
    icpacDekadTemplate: "Tilmaanta abaarta: dekad {date}",
    chirpsObservedTemplate: "Roob la arkay: {mm} mm",
    chirpsPeriodTemplate: "{start} ilaa {end}",
    chirpsAnomalyTemplate: "{pct} marka loo eego celceliska 1991–2020",
    chirpsAnomalyUnavailable: "celceliska wali lama xisaabin",
    rainPctIgnored: "caadiyan halkan 5 maalmood waxaa ka da'a wax ka yar 3 mm, sidaas darteed boqolley lama bixiyo", // TODO(so): translator review
    rainPctUnreliable: "lama isku halleyn karo: caadiyan halkan 5 maalmood waxaa ka da'a 3–5 mm oo keliya", // TODO(so): translator review
    // TODO(so): translator review
    lastSeasonTemplate: "Xilli-roobaadkii weynaa ee ugu dambeeyay ({season}): {mm} mm, {pct}% caadiga",
    rainySeasons: { gu: "Maarso–Maajo", karan: "Luulyo–Sebtembar", deyr: "Oktoobar–Disembar" },
    ndviObservedTemplate: "Dhirta: {pct}% celceliska",
    ndviRawValueTemplate: "NDVI cad {value}",
    ndviInterimTag: "ku meel gaar ah",
    ndviRevisedTag: "la dib u eegay",
    glofasReturnPeriodTemplate: "Qulqulka webiga: {class}",
    glofasValidDateTemplate: "taariikhda {date}",
    glofasClassBelow2yr: "hoosta heerka soo noqnoqoshada 2-sano (caadi)",
    glofasClass2yr5yr: "u dhexeeya heerka 2-sano iyo 5-sano (kor u kacay)",
    glofasClass5yr20yr: "u dhexeeya heerka 5-sano iyo 20-sano (sare)",
    glofasClassAbove20yr: "ka sarreeya heerka soo noqnoqoshada 20-sano (aad u sarreeya)",
    glofasInterimTemplate: "Qulqulka webiga: {cms} m³/s{ratio} (heerarka soo noqnoqoshada wali lama xisaabin)",
    glofasInterimRatioTemplate: " ({ratio}x celceliska muddada dheer)",
    pendingCodesignNote: "Xeerarka halista degmadan weli lama heshiin dowladda dhexe — heerar khatar iyo ogeysiisyo lama soo saarin. Xogta hoose waa tusaale kaliya.",
    dataLayersTitle: "Xogta Ceyriinta",
    forecastAsOfTemplate: "Saadaasha waxay ilaa {time}",
  },
  admin: {
    title: "Maamulka Khatarta",
    subtitle: "Geli xaalad khatar gacanta ah (ICPAC, FEWS NET, DPPB)",
    formRegion: "Degmada",
    formHazard: "Nooca Khatarta",
    formLevel: "Heerka",
    formValidFrom: "Laga Bilaabo",
    formValidTo: "Ilaa",
    formReasoning: "Sababta / Ilaha (ikhtiyaari)",
    formReasoningPlaceholder: "Tusaale: Warbixinta ICPAC ee toddobaadka 30",
    submit: "Diiwaangeli Xaalada Khatarta",
    submitting: "Diiwaangelinaya...",
    success: "Xaaladda khatarta si guul leh ayaa loo diiwaangeliyay.",
    currentStateTitle: "Xaalada Hadda ee Gobolka",
    tableRegion: "Degmada",
    tableHazard: "Khatarta",
    tableLevel: "Heerka",
    tableSource: "Isha",
    tableValidFrom: "Laga Bilaabo",
    tableNeedsReview: "Baaritaan u baahan",
    tableDecision: "Go'aanka",
    decisionConfirmed: "La xaqiijiyay",
    decisionRejected: "La diiday",
    decisionSuperseded: "Waxaa beddelay qiimeyn ka cusub",
    needsReviewTitle: "Baaritaan u Baahan",
    needsReviewEmpty: "Wax safar u baahan lama hayo.",
    confirmSelected: "Xaqiiji Kuwa la Doortay",
    confirmAction: "Xaqiiji",
    confirming: "Waa la xaqiijinayaa...",
    rejectAction: "Diid",
    rejecting: "Waa la diidayaa...",
    selectRow: "Dooro safka",
    reviewConfirmedMessage: "Waa la xaqiijiyay oo hadda waa la daabici karaa.",
    reviewRejectedMessage: "Waa la diiday — wali si gaar ah loo ilaaliyay dadweynaha.",
    staleForecastFlag: "Waxay ku salaysan tahay saadaal waqtigeedii dhaafay",
    staleForecastNote: "Saadaasha webiga ee digniintan lagu saleeyay taariikhdeedii way dhaaftay markii qiimaynta la sameeyay. Hubi xaaladda hadda ka hor intaadan go'aan gaarin.",
    loadError: "Xaaladaha khatarta lama soo dejin karin, markaa liiska hoose ma dhammaystirna. Dib u soo deji bogga.",
    // TODO(so): translator review -- new strings.
    detailsLoadError: "Faahfaahinta waxa la daabici doono lama soo dejin karin, markaa waxba lama xaqiijin karo hadda. Dib u soo deji bogga.",
    dataUsedTitle: "Xogta la isticmaalay",
    dataNotUsedTitle: "Aan la isticmaalin, aad bay u duugowday",
    noSources: "Xog lama diiwaangelin.",
    openMeteoName: "Saadaasha roobka (Open-Meteo)",
    forecastRainTemplate: "{mm} mm wadarta 14 maalmood",
    readingAgeTemplate: "da'da maanta: {days} maalmood",
    forecastAgeTemplate: "la soo qaatay {days} maalmood ka hor",
    risksTitle: "Khataraha caafimaadka ee xaqiijintu daabici doonto",
    noRisks: "Ma jiraan. Xaqiijintu waxay daabacaysaa heerka khatarta oo keliya.",
    emergencyRiskStaysHidden: "Waa heer xaalad degdeg ah: way qarsoonaanaysaa xitaa haddii aad xaqiijiso.",
    ruleNotChecked: "Shuruudaha xeerkan lama hubin. Khatartan waxaa la sameeyay ka hor intaan hubintu bilaaban.",
  },
  reviewQueue: {
    title: "Safka Baaritaanka",
    subtitle: "Natiijooyinka AI ee ku guuldareystay xaqiijinta qaab-dhismeedka ama xeerarka",
    filterStage: "Marxaladda",
    filterAllStages: "Dhammaan Marxaladaha",
    filterDate: "Taariikhda",
    interpret: "Fasiraadda (Stage 1)",
    anticipate: "Saadaasha (Stage 2)",
    advisor: "La-taliyaha (RAG Chat)",
    advisory: "Abuurista Ogeysiiska",
    outlook: "Sokeeyaha Toddobaadlaha ah",
    tableStage: "Marxaladda",
    tableRegion: "Degmada",
    tableReason: "Sababta",
    tableTimestamp: "Waqtiga",
    tableStatus: "Xaaladda",
    viewPayload: "Muuji Xogta Ceyriinka",
    hidePayload: "Qari Xogta Ceyriinka",
    resolveAction: "Xaliyay",
    dismissAction: "Diiwaan gali oo Xaayi",
    statusPending: "Sugaya",
    statusResolved: "La xaliyay",
    statusDismissed: "La xaayay",
    supersededReason: "Sababta: waxaa beddelay qiimeyn ka cusub",
    decidedLimitNote: "Waxaa la muujiyay dhammaan kuwa sugaya iyo {count}-kii ugu dambeeyay ee la go'aamiyay.",
    empty: "Safka baaritaanku waa faaruq — wax lama gudbin.",
    resolvedMessage: "Waa la calaamadeeyay in la xaliyay.",
    dismissedMessage: "Waa la xaayay.",
  },
  aiLogs: {
    title: "Diiwaanka Wicitaannada AI",
    subtitle: "Diiwaan aan la beddeli karin oo wicitaan kasta oo AI ah — talada, jawaabta, iyo xaqiijinta",
    filterStage: "Marxaladda",
    filterAllStages: "Dhammaan Marxaladaha",
    filterRegion: "Degmada",
    filterAllRegions: "Dhammaan Degmooyinka",
    filterResult: "Natiijada Xaqiijinta",
    filterAllResults: "Dhammaan Natiijooyinka",
    filterDate: "Taariikhda",
    applyFilters: "Dabaq Kala-soocyada",
    tableStage: "Marxaladda",
    tableRegion: "Degmada",
    tableModel: "Qaabka AI",
    tableTimestamp: "Waqtiga",
    tableResult: "Natiijada",
    viewDetail: "Faahfaahin",
    empty: "Wax diiwaan ah lama helin.",
    resultValid: "Sax",
    resultInvalid: "Khalad",
    resultRetryValid: "Isku day 2aad — Sax",
    resultRetryInvalid: "Isku day 2aad — Khalad",
    resultEscalated: "Loo gudbiyay Baaritaan",
    resultRefusedNoSources: "La diiday — Ilo lama helin",
    resultRefusedDosingQuestion: "La diiday — Su'aal qiyaas daawo",
    detailTitle: "Faahfaahinta Wicitaanka AI",
    detailPrompt: "Talada la siiyay AI-ga",
    detailRawResponse: "Jawaabta Ceyriinka ah",
    detailError: "Khaladka",
    detailNoRawResponse: "Jawaab ceyriin ah lama duubin.",
    detailNoError: "Khalad lama diiwaangelin.",
    backToList: "Ku noqo Liiska",
    pagePrev: "Ka Hor",
    pageNext: "Xiga",
    pageInfoTemplate: "Bogga {page} ee {total}",
  },
  recommendedActions: {
    title: "Tallaabooyinka La Talinayo",
    empty: "Weli tallaabooyin lama qeexin khatarkan.",
    responsibleActorLabel: "Mas'uulka",
    timeframeLabel: "Muddada",
    unspecified: "Lama qeexin",
    ruleLabel: "Xeerka",
    adminTitle: "Tallaabooyinka La Talinayo (Maamul)",
    adminSubtitle:
      "Tafatir mas'uulka, muddada, iyo heerka ugu yar ee tallaabo kasta oo laga soo qaatay jadwalka xeerarka",
    adminResponsibleActorPlaceholder: "Tusaale: Xafiiska Caafimaadka Degmada",
    adminTimeframePlaceholder: "Tusaale: 7 maalmood gudahood",
    adminMinLevelLabel: "Heerka ugu yar",
    adminMinLevelAny: "Heer kasta",
    adminSourceLabel: "Ilaha",
    adminProvenanceRulesTable: "Jadwalka Xeerarka",
    adminProvenanceSop: "SOP",
    adminSave: "Kaydi",
    adminSaving: "Waa la kaydinayaa...",
    adminSaved: "Waa la kaydiyay.",
  },
  alerts: {
    title: "Digniinaha",
    subtitle: "Dhacdooyinka ogeysiiska ee la abuuray, oo leh taariikh nolosha oo la raad-raaco",
    frameworkFraming:
      "Lakabka diyaargarowga & falcelinta — EW4All Qaybta 4, oo la jaanqaadi karo Module-ka Tababarka WHO.",
    filterStatus: "Xaaladda",
    filterAllStatuses: "Dhammaan Xaaladaha",
    filterLevel: "Heerka",
    filterAllLevels: "Dhammaan Heerarka",
    filterWoreda: "Degmada",
    filterAllWoredas: "Dhammaan Degmooyinka",
    filterDate: "Taariikhda",
    applyFilters: "Dabaq Kala-soocyada",
    tableWoreda: "Degmada",
    tableRisk: "Khatarta",
    tableLevel: "Heerka",
    tableWindow: "Muddada",
    tableStatus: "Xaaladda",
    tableAge: "Da'da",
    empty: "Wax digniin ah lama helin.",
    viewDetail: "Faahfaahin",
    ageJustNow: "Hadda",
    ageHoursTemplate: "{hours} saac ka hor",
    ageDaysTemplate: "{days} maalmood ka hor",
    statusCreated: "La abuuray",
    statusSent: "La diray",
    statusReceived: "La helay",
    statusAcknowledged: "La aqoonsaday",
    statusActionTaken: "Tallaabo la qaaday",
    statusOutcomeRecorded: "Natiijada la diiwaangeliyay",
    createAlertAction: "Abuur Digniin",
    creatingAlert: "Waa la abuurayaa...",
    createAlertSuccess: "Digniinta si guul leh ayaa loo abuuray.",
    detailTitle: "Faahfaahinta Digniinta",
    detailBackToList: "Ku noqo Liiska",
    detailNoChannelNotice:
      "Digniintan wali lama dirin qaab kasta (SMS, iimayl, WhatsApp) — waxay ku jirtaa bogga maamulka oo keliya ilaa mid la diro ama qof si gacan ah u diiwaangeliyo.",
    detailTimelineTitle: "Taariikhda Dhacdooyinka",
    detailLinkedRiskTitle: "Khatarta Caafimaadka ee ku Xiran",
    detailRecommendedActionsTitle: "Tallaabooyinka La Talinayo",
    detailAcknowledgeAction: "Aqoonso",
    detailAcknowledging: "Waa la aqoonsanayaa...",
    detailAcknowledged: "Waa la aqoonsaday.",
    detailRecordActionTaken: "Diiwaangeli Tallaabada la Qaaday",
    detailRecordingActionTaken: "Waa la diiwaangelinayaa...",
    detailActionTakenRecorded: "Tallaabada waa la diiwaangeliyay.",
    detailCommentLabel: "Faallo",
    detailCommentPlaceholder: "Sharraxaad ku saabsan tallaabada la qaaday...",
    detailLinkRecommendedActionLabel: "Ku xiraan tallaabo la talinayay (ikhtiyaari)",
    detailLinkRecommendedActionNone: "Lama xirin tallaabo gaar ah",
    detailRecordOutcome: "Diiwaangeli Natiijada",
    detailRecordingOutcome: "Waa la diiwaangelinayaa...",
    detailOutcomeRecorded: "Natiijada waa la diiwaangeliyay.",
    detailOutcomePlaceholder: "Waxa dhacay...",
    detailEventActorTemplate: "{role}",
  },
  outcomes: {
    title: "Natiijooyinka Caafimaadka",
    subtitle: "Xogta dhabta ah ee la soo xareeyay — kaydka xaqiijinta saadaasha (Qaybta E)",
    formTitle: "Geli Natiijo Cusub",
    formRegion: "Degmada",
    formDisease: "Cudurka / Xaaladda",
    formDiseasePlaceholder: "Tusaale: Kolera, Nafiisnimo Daran (SAM)",
    formPeriodStart: "Muddada — Laga Bilaabo",
    formPeriodEnd: "Muddada — Ilaa",
    formCaseCount: "Tirada Kiisaska",
    formAdmissionCount: "Tirada la Seexiyay",
    formDeathCount: "Tirada Dhimashada",
    formConfirmed: "Xaqiijin Heerka Halista",
    formConfirmedUnspecified: "Lama qeexin",
    formConfirmedYes: "Waa la xaqiijiyay",
    formConfirmedNo: "Lama xaqiijin",
    formConfirmationBasis: "Sababta Xaqiijinta",
    formConfirmationBasisPlaceholder: "Tusaale: IPC Heerka 4, Qaraxa kolerada oo uu shaaciyay Xafiiska Caafimaadka Gobolka",
    formDataSource: "Isha Xogta",
    formDataSourcePlaceholder: "Tusaale: Warbixinta Toddobaadlaha ee PHEM",
    formSourceReference: "Tixraaca Ilaha (ikhtiyaari)",
    formReportedAt: "Taariikhda Warbixinta (ikhtiyaari)",
    formNotes: "Faallooyin (ikhtiyaari)",
    submit: "Diiwaangeli Natiijada",
    submitting: "Diiwaangelinaya...",
    success: "Natiijada si guul leh ayaa loo diiwaangeliyay.",
    csvImportTitle: "Soo Dejinta CSV (Dhowr Saf oo Mar Keliya)",
    csvImportHint:
      "Ku dheji qoraal CSV ah oo leh saf-cinwaan: region,disease,period_start,period_end,case_count,admission_count,death_count,confirmed,confirmation_basis,data_source,source_reference,reported_at,notes",
    csvImportPlaceholder: "region,disease,period_start,period_end,data_source\nKebri Beyah,Kolera,2026-07-01,2026-07-07,Warbixinta PHEM",
    csvImportSubmit: "Soo Dejii CSV-ga",
    csvImportSubmitting: "Waa la soo dejinayaa...",
    csvImportSuccessTemplate: "{count} saf ayaa la diiwaangeliyay.",
    csvImportSkippedTemplate: "{count} saf ayaa la booday:",
    tableTitle: "Natiijooyinka la Diiwaangeliyay",
    filterRegion: "Degmada",
    filterAllRegions: "Dhammaan Degmooyinka",
    filterDisease: "Cudurka",
    filterDiseasePlaceholder: "Raadi cudur...",
    filterDate: "Taariikhda (gudaha muddada)",
    applyFilters: "Dabaq Kala-soocyada",
    tableWoreda: "Degmada",
    tableDisease: "Cudurka",
    tablePeriod: "Muddada",
    tableCases: "Kiisas",
    tableAdmissions: "La Seexiyay",
    tableDeaths: "Dhimasho",
    tableConfirmed: "Xaqiijin",
    tableSource: "Isha",
    tableEnteredAt: "Waqtiga la Geliyay",
    empty: "Wax natiijo ah lama diiwaangelin weli. Waa caadi in boggani faaruq yahay ilaa xog dhab ah la helo.",
    unspecified: "Lama qeexin",
  },
  advisor: {
    title: "La-taliyaha AI",
    disclaimer:
      "Wuxuu ka jawaabaa oo keliya ilaha protocol-ka ee la geliyay (WHO, Sphere, iwm). Ma bixiyo qiyaas daawo bukaan gaar ah.",
    placeholder: "Weydii su'aal protocol caafimaad oo ku saabsan...",
    send: "Dir",
    sending: "Waa la diraayaa...",
    emptyState: "Weydii su'aal protocol caafimaad oo ku saabsan, tusaale ahaan:",
    exampleQuestions: [
      "Waa maxay tallaabooyinka ugu horreeya ee daaweynta AWD?",
      "Waa maxay calaamadaha nafiisnimada carruurta (malnutrition)?",
      "Waa maxay calaamadaha kolerada ee la baarayo?",
    ],
    sourcesLabel: "Ilaha",
    errorMessage: "Wax baa qaldamay. Fadlan mar kale isku day.",
    unavailableMessage: "La-taliyuhu si ku meel gaar ah looma heli karo. Fadlan mar dambe isku day.", // TODO(so): translator review
  },
  advisories: {
    title: "Abuurista Ogeysiisyada",
    subtitle: "Dooro degmo si aad uga soo saarto ogeysiis ku salaysan xaaladda hadda jirta",
    frameworkFraming: "Lakabka faafinta digniinta — EW4All Qaybta 3.",
    selectRegion: "Degmada",
    selectRegionPlaceholder: "Dooro degmo...",
    generate: "Samee Ogeysiis",
    generating: "Waa la soo saarayaa...",
    regenerate: "Dib u samee",
    noData: "Xaalad khatar oo la xaqiijiyay lagama helin degmadan — ogeysiis lama samayn karo.",
    escalated: "Soo saarista way fashilantay oo waxay u gudbisay dib-u-eegis. Fadlan mar kale isku day.",
    rulesPendingCodesign: "Xeerarka halista degmadan weli lama heshiin dowladda dhexe — ogeysiis lama samayn karo.",
    errorMessage: "Wax baa qaldamay. Fadlan mar kale isku day.",
    formatWhatsapp: "WhatsApp",
    formatRadio: "Raadiyaha",
    formatMemo: "Warqad Rasmi ah",
    draftBadge: "Qabyo",
    publishedBadge: "La Daabacay",
    draftBanner: "Qabyo — wali lama daabicin. Ansixi si loo daabaco.",
    publishedBanner: "La daabacay oo hadda firfircoon yahay.",
    approverNameLabel: "Magaca ansixiyaha",
    approverNamePlaceholder: "Tusaale: Faadumo Cali, Sarkaal Caafimaad",
    approveButton: "Ansixi oo Daabac",
    approving: "Waa la ansixinayaa...",
    approveSuccess: "Ogeysiiska si guul leh ayaa loo ansixiyay oo loo daabacay.",
    viewPublicPage: "Fur Bogga Guud",
    copyLink: "Koobi Linkiga",
    linkCopied: "Linkiga waa la koobiyay!",
    generateAdminOnly: "Kaliya maamulayaasha ayaa soo saari kara ogeysiisyo cusub.",
    approveWrongRegion: "Waxaad kaliya ansixin kartaa ogeysiisyada degmada laguu xilsaaray.",
    noRegionAssigned: "Akoonkaaga wali lama xilsaarin degmo. La xiriir maamule.",
  },
  publicAdvisory: {
    draftNotice: "Ogeysiiskan wali lama daabicin.",
    notFound: "Ogeysiiskan lama helin ama lama daabicin.",
    switchLanguage: "Ku eeg luqad kale",
    generatedBy: "Waxaa soo saaray",
    publishedOn: "La daabacay",
    officialLabel: "Ogeysiis Rasmi ah",
    approvedByLabel: "Waxaa ansixiyay",
    printLabel: "Daabac",
  },
  outlook: {
    title: "Sokeeyaha Caafimaadka-Cimilada ee Toddobaadlaha ah",
    // TODO(so): translator review -- new string.
    scopeBadge: "Gobolka Soomaalida, Itoobiya",
    // TODO(so): translator review -- rewritten to state the Ethiopia-only scope outright.
    subtitle: "Sokeeye toddobaadle oo Gobolka Soomaalida ee Itoobiya, oo lagu salaynayo xogta la diiwaangeliyay. Degmooyinka tijaabada ah ee Kenya, Uganda iyo Koonfur Afrika kuma jiraan — xeerarkoodu weli way qorshaynayaan.",
    generate: "Samee sokeeyaha toddobaadkan",
    generating: "Waa la samaynayaa...",
    alreadyExists: "Sokeeyaha muddadan horeba loo sameeyay — waxaa hoos ku muuqda.",
    noData: "Xog kuma filna in sokeeye la sameeyo hadda.",
    escalated: "Soo-saarista AI way fashilantay oo waxay u gudubtay dib-u-eegis.",
    errorMessage: "Khalad ayaa dhacay.",
    draftBanner: "Qabyo-qoraal — wali lama ansixin",
    publishedBanner: "La daabacay",
    approverNameLabel: "Magaca ansixiyaha",
    approverNamePlaceholder: "Geli magacaaga",
    approveButton: "Ansixi",
    approving: "Waa la ansixinayaa...",
    approveSuccess: "Waa la ansixiyay oo la daabacay.",
    viewPublicPage: "Fiiri boggan la wadaagi karo",
    copyLink: "Koobiyee",
    linkCopied: "La koobiyeeyay",
    generateAdminOnly: "Maamulayaasha keliya ayaa samayn kara sokeeye cusub.",
    listTitle: "Sokeeyayaasha Hore",
    periodTemplate: "{start} ilaa {end}",
    noOutlooksYet: "Wali sokeeye lama samayn.",
    totalWoredasTemplate: "{count} degmo oo la fiirinayo",
    hazardPictureTitle: "Xaalada Khatarta Gobolka",
    highestRiskTitle: "Degmooyinka Khatarta ugu Sarreysa",
    noHighestRisk: "Degmo aan heerkeedu ka sarrayn 'la socod' lama helin toddobaadkan.",
    changesTitle: "Isbeddellada tan iyo Toddobaadkii hore",
    noChanges: "Degmo heerkeedu isbeddelay ama kalabar caadi ka baxday lama helin toddobaadkan.",
    methodCaveatsTitle: "Ogeysiis: Isbeddel Habraac ah oo Dhacay Mudadan",
    levelChangeTemplate: "{region}: {from} → {to}",
    anomalyShiftTemplate: "{region} ({variable}): {from} → {to}",
    rainfallVariableLabel: "roobka",
    ndviVariableLabel: "dhirta",
    healthRisksTitle: "Khataraha Caafimaadka ee la Filayo",
    noHealthRisks: "Khataro caafimaad oo la filayo lama diiwaangelin.",
    citedRulesTemplate: "Sida ku xusan: {codes}",
    actionsTitle: "Tallaabooyinka Diyaargarowga",
    noActions: "Tallaabooyin gaar ah lagama baahna toddobaadkan.",
    dataVintageTitle: "Ilaha Xogta iyo Waqtigooda",
    uncertaintyNote: "Sokeeyahani wuxuu ku salaysan yahay xog la soo koobay — eeg ilaha xogta iyo waqtigooda kor ku xusan si aad u fahanto kalsoonida.",
    formatTabsTitle: "Qaabab",
  },
  publicOutlook: {
    notFound: "Sokeeyahan lama helin ama lama daabicin.",
    printLabel: "Daabac",
    officialLabel: "Sokeeye Rasmi ah",
    publishedOn: "La daabacay",
    approvedByLabel: "Waxaa ansixiyay",
    generatedBy: "Waxaa soo saaray",
    periodTemplate: "Muddada warbixinta: {start} ilaa {end}",
  },
  publicOutlooks: {
    title: "Sokeeyayaasha Toddobaadlaha ah",
    // TODO(so): translator review -- new string.
    scopeBadge: "Gobolka Soomaalida, Itoobiya",
    // TODO(so): translator review -- rewritten to state the Ethiopia-only scope outright.
    subtitle: "Warbixinno la daabacay oo koobaya xaalada khatarta caafimaad-cimilada ee Gobolka Soomaalida ee Itoobiya. Degmooyinka tijaabada ah ee Kenya, Uganda iyo Koonfur Afrika kuma jiraan.",
    emptyTitle: "Wali lama daabicin sokeeye",
    emptyBody: "Sokeeyaha koowaad ee la ansixiyo ayaa halkan ka soo muuqan doona.",
    periodTemplate: "{start} ilaa {end}",
    publishedOnLabel: "La daabacay",
    approvedByRoleTemplate: "Waxaa ansixiyay {role}",
    readMoreCta: "Akhri sokeeyaha oo dhan →",
    backLink: "Ku noqo Bogga Hore",
  },
  auth: {
    title: "Gal Degdeg",
    emailLabel: "Iimaylka",
    emailPlaceholder: "adiga@tusaale.com",
    sendLink: "Dir Xiriirinta Sixirka",
    sending: "Waa la dirayaa...",
    checkEmail: "Hubi iimaylkaaga — waxaan kuu dirnay xiriir aad ku geli karto.",
    // TODO(so): translator review -- new strings.
    inviteOnly: "Waxaa geli kara oo keliya dadka la casuumay. Haddii aad u baahan tahay, casuumaad weydii kooxda Degdeg.",
    noAccount: "Iimaylkan ma laha akoon shaqaynaya. Haddii lagu casuumay, marka hore fur xiriirka ku jira iimaylka casuumaadda. Haddii kale, casuumaad weydii kooxda Degdeg.",
    inviteLinkFailed: "Xiriirka casuumaaddu wuu dhacay ama horay ayaa loo isticmaalay. Isku day inaad iimaylkaaga hoos ku gasho. Haddii ay shaqayn weydo, weydii casuumaad cusub.",
    signIn: "Gal",
    signOut: "Ka bax",
    roles: {
      admin: "Maamule",
      health_officer: "Sarkaal Caafimaad",
      drm: "Sarkaal Maareynta Masiibada",
      viewer: "Daawade",
    },
  },
  nav: {
    dashboard: "Guudmarka",
    advisor: "La-taliyaha",
    advisories: "Ogeysiisyada",
    outlook: "Sokeeyaha Toddobaadlaha",
    admin: "Maamulka",
    reviewQueue: "Safka Baaritaanka",
    aiLogs: "Diiwaanka AI",
    actions: "Tallaabooyinka",
    alerts: "Digniinaha",
    outcomes: "Natiijooyinka",
    frameworks: "Qaab-dhismeedyada",
  },
  accessDenied: {
    title: "Ma lihid Ogolaansho",
    message: "Akoonkaaga uma oggola inuu bogaan arko.",
    backLink: "Ku noqo Guudmarka",
  },
};

const en: Dictionary = {
  appName: "Degdeg",
  tagline: "Climate–health early warning for Eastern and Southern Africa",
  languageToggle: { controlLabel: "Choose language" },
  aiContentEnglishNote: "This text is AI-generated and is shown in English.",
  map: {
    legendTitle: "Hazard Level",
    legendWhoLink: "WHO-compatible alert levels",
    loading: "Loading map...",
    noData: "No usable data",
    dataAsOfTemplate: "Data as of {time}",
    unitNameByCountry: {
      ETH: "Woreda",
      KEN: "County",
      UGA: "District",
      ZAF: "District Municipality",
    },
    unitNameFallback: "Region",
    runFailedTodayTemplate: "Today's update didn't complete. Levels shown are from {date}.",
    runFailedTemplate: "The last update didn't complete. Levels shown are from {date}.",
    loadErrorTitle: "Hazard levels could not be loaded",
    loadErrorBody: "No hazard levels can be shown right now. This does not mean there is no hazard.",
    loadErrorRetry: "Try again",
  },
  freshness: {
    staleTemplate: "Old reading: {days} days",
    expiredTemplate: "Out of date: {days} days old, not used in assessments",
    staleForecastTemplate: "Old forecast (days past its date: {days})",
    expiredForecastTemplate: "Out-of-date forecast (days past its date: {days}), not used in assessments",
  },
  heldUpdate: {
    pending: "Update awaiting review",
    rejected: "Latest update not approved",
    lastPublishedTemplate: "Last published level: {date}",
    healthImpactsNote: "These come from the last published assessment. There is a newer one that is not shown here.",
  },
  mapLayers: {
    controlLabel: "Map Layer",
    layerNames: {
      risk: "Climate-Health Risk",
      drought: "Drought Hazard Level",
      flood: "Flood Hazard Level",
      rainfall_anomaly: "Rainfall Anomaly",
      ndvi: "Vegetation Condition",
      cdi: "Drought Indicator (ICPAC)",
      glofas: "River Discharge (GloFAS)",
    },
    observedBadge: "Observed",
    forecastBadge: "Forecast",
    riskVintageNote: "AI assessment — combines the drought and flood assessments below",
    droughtVintageNote: "AI assessment — 14-day Open-Meteo forecast combined with CDI/CHIRPS/NDVI observed evidence where available",
    floodVintageNote: "AI assessment — Open-Meteo rainfall forecast, combined with GloFAS river discharge for riverine woredas (Ethiopia only)",
    chirpsVintageTemplate: "CHIRPS observed, pentad {start}–{end}",
    ndviVintageTemplate: "FEWS NET eVIIRS observed, dekad {start}–{end} ({status})",
    interimLabel: "provisional",
    revisedLabel: "revised",
    cdiVintageTemplate: "ICPAC dekad {start} — published with a 3–13 week lag",
    glofasVintageTemplate: "GloFAS forecast for {date} (+24h leadtime)",
    glofasInterimCaption: "Shown vs. long-term average — return-period thresholds not yet computed",
    rainPctIgnoredLabel: "Normal is under 3 mm in 5 days: no percentage",
    rainPctUnreliableCaption: "Where 3–5 mm is normal in 5 days, the percentage is unreliable",
    units: {
      rainfallAnomaly: "% of normal",
      ndvi: "% of mean",
      cdi: "0–14 scale",
      glofas: "× long-term average",
    },
    unitsShort: {
      rainfallAnomaly: "%",
      ndvi: "%",
      glofas: "×",
    },
    noUsableData: "No usable data",
    notApplicable: "Not applicable",
    pendingCodesignLabel: "Rules pending national co-design",
    cdiClassLabels: {
      none: "No drought signal",
      watch: "Watch",
      warning: "Warning",
      alert: "Alert",
      partial_recovery: "Partial recovery",
      full_recovery: "Full recovery",
    },
    chirpsBucketLabels: [
      "Severe deficit (≤-50%)",
      "Below normal (-50% to -20%)",
      "Near normal (-20% to +20%)",
      "Above normal (+20% to +50%)",
      "Much above normal (≥+50%)",
    ],
    ndviBucketLabels: [
      "Much below normal (<70%)",
      "Below normal (70–90%)",
      "Near normal (90–110%)",
      "Above normal (110–130%)",
      "Much above normal (≥130%)",
    ],
    glofasBucketLabels: [
      "Well below average (<0.5×)",
      "Below average (0.5–1×)",
      "Near/above average (1–2×)",
      "Elevated (2–5×)",
      "Extreme (≥5×)",
    ],
  },
  countrySelector: {
    controlLabel: "Country",
    all: "All",
    ETH: "Ethiopia",
    KEN: "Kenya",
    UGA: "Uganda",
    ZAF: "South Africa",
    coverageNoteTemplate: "{count} countries · Ethiopia operational",
  },
  hazard: {
    drought: "Drought",
    flood: "Flood",
  },
  level: {
    low: "Low",
    watch: "Watch",
    warning: "Warning",
    emergency: "Emergency",
    none: "No usable data",
  },
  panel: {
    titleByCountry: {
      ETH: "Woreda Detail",
      KEN: "County Detail",
      UGA: "District Detail",
      ZAF: "District Municipality Detail",
    },
    titleFallback: "Region Detail",
    currentLevels: "Current Hazard Levels",
    rainfallTitle: "Next 14-Day Rainfall",
    rainfallUnit: "mm",
    healthImpactsTitle: "Anticipated Health Impacts",
    noHealthImpacts: "No anticipated health impacts on record.",
    prepareTitle: "Prepare",
    prepareIntro: "Readiness steps for the Watch level. They are not a prediction of disease.",
    prepareHeldNote: "Based on the last published level. There is a newer assessment that is not shown here.",
    prepareReviewedTemplate: "Reviewed by {name}, {date}",
    prepareBureauPendingTemplate: "v{version} — pending Regional Health Bureau review",
    prepareBureauReviewedTemplate: "v{version} — reviewed by the Regional Health Bureau, {date}",
    windowLabel: "Anticipated window",
    assumedTemplate: "Assumed, not checked: {conditions}",
    assumedConditions: {
      displacement: "people displaced",
      migration: "pastoral migration",
      livestock_stress: "livestock in poor condition",
      facility_in_catchment: "a health facility in the flooded area",
      inundation: "land under water",
      heatwave: "a heatwave",
    },
    weeksFromNow: "weeks from now",
    close: "Close",
    confidence: "AI confidence",
    aiReasoningLabel: "AI reasoning",
    floodLimitedDataQualifier: "Limited data — based on local rainfall only",
    lowConfidenceQualifier: "Low confidence — limited data",
    icpacDekadTemplate: "Drought indicator: dekad {date}",
    chirpsObservedTemplate: "Observed rainfall: {mm} mm",
    chirpsPeriodTemplate: "{start} to {end}",
    chirpsAnomalyTemplate: "{pct} vs. the 1991–2020 normal",
    chirpsAnomalyUnavailable: "normal not yet computed",
    rainPctIgnored: "under 3 mm is normal here in 5 days, so no percentage is given",
    rainPctUnreliable: "unreliable: only 3–5 mm is normal here in 5 days",
    lastSeasonTemplate: "Last main rainy season ({season}): {mm} mm, {pct}% of normal",
    rainySeasons: { gu: "March–May", karan: "July–September", deyr: "October–December" },
    ndviObservedTemplate: "Vegetation: {pct}% of normal",
    ndviRawValueTemplate: "raw NDVI {value}",
    ndviInterimTag: "provisional",
    ndviRevisedTag: "revised",
    glofasReturnPeriodTemplate: "River discharge: {class}",
    glofasValidDateTemplate: "for {date}",
    glofasClassBelow2yr: "below the 2-year return-period threshold (normal)",
    glofasClass2yr5yr: "between the 2- and 5-year return-period thresholds (elevated)",
    glofasClass5yr20yr: "between the 5- and 20-year return-period thresholds (high)",
    glofasClassAbove20yr: "above the 20-year return-period threshold (extreme)",
    glofasInterimTemplate: "River discharge: {cms} m³/s{ratio} (return-period thresholds not yet computed)",
    glofasInterimRatioTemplate: " ({ratio}x long-term average)",
    pendingCodesignNote: "Hazard rules for this region are pending national co-design — no hazard levels or advisories are issued yet. Data layers below are shown for reference only.",
    dataLayersTitle: "Data Layers",
    forecastAsOfTemplate: "Forecast as of {time}",
  },
  admin: {
    title: "Hazard Admin",
    subtitle: "Manually set a hazard state (ICPAC, FEWS NET, DPPB bulletins)",
    formRegion: "Woreda",
    formHazard: "Hazard type",
    formLevel: "Level",
    formValidFrom: "Valid from",
    formValidTo: "Valid to",
    formReasoning: "Reasoning / source (optional)",
    formReasoningPlaceholder: "e.g. ICPAC week 30 bulletin",
    submit: "Submit hazard state",
    submitting: "Submitting...",
    success: "Hazard state recorded successfully.",
    currentStateTitle: "Current Regional State",
    tableRegion: "Woreda",
    tableHazard: "Hazard",
    tableLevel: "Level",
    tableSource: "Source",
    tableValidFrom: "Valid from",
    tableNeedsReview: "Needs review",
    tableDecision: "Decision",
    decisionConfirmed: "Confirmed",
    decisionRejected: "Rejected",
    decisionSuperseded: "Replaced by a newer assessment",
    needsReviewTitle: "Needs Review",
    needsReviewEmpty: "Nothing pending review.",
    confirmSelected: "Confirm Selected",
    confirmAction: "Confirm",
    confirming: "Confirming...",
    rejectAction: "Reject",
    rejecting: "Rejecting...",
    selectRow: "Select row",
    reviewConfirmedMessage: "Confirmed — now published.",
    reviewRejectedMessage: "Rejected — stays hidden from the public dashboard.",
    staleForecastFlag: "Based on an out-of-date forecast",
    staleForecastNote: "The river forecast behind this warning was already past its date when the assessment was made. Check current conditions before deciding.",
    loadError: "Hazard states could not be loaded, so the lists below are incomplete. Reload the page.",
    detailsLoadError: "The details of what would be published could not be loaded, so nothing can be confirmed right now. Reload the page.",
    dataUsedTitle: "Data used",
    dataNotUsedTitle: "Not used, too old",
    noSources: "No data sources recorded.",
    openMeteoName: "Rainfall forecast (Open-Meteo)",
    forecastRainTemplate: "{mm} mm in total over 14 days",
    readingAgeTemplate: "age today: {days} days",
    forecastAgeTemplate: "fetched {days} days ago",
    risksTitle: "Health risks that confirming will publish",
    noRisks: "None. Confirming publishes only the hazard level.",
    emergencyRiskStaysHidden: "Emergency level: stays hidden even after you confirm.",
    ruleNotChecked: "This rule's conditions were not checked. The risk was made before the checks began.",
  },
  reviewQueue: {
    title: "Review Queue",
    subtitle: "AI outputs that failed schema or grounding validation",
    filterStage: "Stage",
    filterAllStages: "All Stages",
    filterDate: "Date",
    interpret: "Interpret (Stage 1)",
    anticipate: "Anticipate (Stage 2)",
    advisor: "Advisor (RAG Chat)",
    advisory: "Advisory Generator",
    outlook: "Weekly Outlook",
    tableStage: "Stage",
    tableRegion: "Woreda",
    tableReason: "Reason",
    tableTimestamp: "Timestamp",
    tableStatus: "Status",
    viewPayload: "View raw payload",
    hidePayload: "Hide raw payload",
    resolveAction: "Resolve",
    dismissAction: "Dismiss",
    statusPending: "Pending",
    statusResolved: "Resolved",
    statusDismissed: "Dismissed",
    supersededReason: "Reason: superseded by a newer assessment",
    decidedLimitNote: "Showing every pending item and the latest {count} decided items.",
    empty: "The review queue is empty — nothing has been escalated.",
    resolvedMessage: "Marked as resolved.",
    dismissedMessage: "Dismissed.",
  },
  aiLogs: {
    title: "AI Call Log",
    subtitle: "Immutable record of every AI call — the prompt, the response, and the validation outcome",
    filterStage: "Stage",
    filterAllStages: "All Stages",
    filterRegion: "Woreda",
    filterAllRegions: "All Woredas",
    filterResult: "Validation Result",
    filterAllResults: "All Results",
    filterDate: "Date",
    applyFilters: "Apply Filters",
    tableStage: "Stage",
    tableRegion: "Woreda",
    tableModel: "Model",
    tableTimestamp: "Timestamp",
    tableResult: "Result",
    viewDetail: "View",
    empty: "No log entries found.",
    resultValid: "Valid",
    resultInvalid: "Invalid",
    resultRetryValid: "Retry — Valid",
    resultRetryInvalid: "Retry — Invalid",
    resultEscalated: "Escalated to Review",
    resultRefusedNoSources: "Refused — No Sources",
    resultRefusedDosingQuestion: "Refused — Dosing Question",
    detailTitle: "AI Call Detail",
    detailPrompt: "Prompt given to the AI",
    detailRawResponse: "Raw Response",
    detailError: "Error",
    detailNoRawResponse: "No raw response recorded.",
    detailNoError: "No error recorded.",
    backToList: "Back to List",
    pagePrev: "Previous",
    pageNext: "Next",
    pageInfoTemplate: "Page {page} of {total}",
  },
  recommendedActions: {
    title: "Recommended Actions",
    empty: "No recommended actions defined for this risk yet.",
    responsibleActorLabel: "Responsible",
    timeframeLabel: "Timeframe",
    unspecified: "Not specified",
    ruleLabel: "Rule",
    adminTitle: "Recommended Actions (Admin)",
    adminSubtitle:
      "Edit the responsible actor, timeframe, and minimum level for each action migrated from the rules table",
    adminResponsibleActorPlaceholder: "e.g. Woreda health office",
    adminTimeframePlaceholder: "e.g. within 7 days",
    adminMinLevelLabel: "Minimum level",
    adminMinLevelAny: "Any level",
    adminSourceLabel: "Source",
    adminProvenanceRulesTable: "Rules Table",
    adminProvenanceSop: "SOP",
    adminSave: "Save",
    adminSaving: "Saving...",
    adminSaved: "Saved.",
  },
  alerts: {
    title: "Alerts",
    subtitle: "Notification events created from confirmed risks, with a tracked lifecycle",
    frameworkFraming:
      "The preparedness-and-response layer — EW4All Pillar 4, in the spirit of the WHO Training Module's guidance on linking forecasts to response actions.",
    filterStatus: "Status",
    filterAllStatuses: "All Statuses",
    filterLevel: "Level",
    filterAllLevels: "All Levels",
    filterWoreda: "Woreda",
    filterAllWoredas: "All Woredas",
    filterDate: "Date",
    applyFilters: "Apply Filters",
    tableWoreda: "Woreda",
    tableRisk: "Risk",
    tableLevel: "Level",
    tableWindow: "Window",
    tableStatus: "Status",
    tableAge: "Age",
    empty: "No alerts found.",
    viewDetail: "View",
    ageJustNow: "Just now",
    ageHoursTemplate: "{hours}h ago",
    ageDaysTemplate: "{days}d ago",
    statusCreated: "Created",
    statusSent: "Sent",
    statusReceived: "Received",
    statusAcknowledged: "Acknowledged",
    statusActionTaken: "Action Taken",
    statusOutcomeRecorded: "Outcome Recorded",
    createAlertAction: "Create Alert",
    creatingAlert: "Creating...",
    createAlertSuccess: "Alert created successfully.",
    detailTitle: "Alert Detail",
    detailBackToList: "Back to List",
    detailNoChannelNotice:
      "This alert has not been sent through any channel yet (SMS, email, WhatsApp) — it is only visible here on the dashboard until it's dispatched or someone manually records that it was.",
    detailTimelineTitle: "Event Timeline",
    detailLinkedRiskTitle: "Linked Health Risk",
    detailRecommendedActionsTitle: "Recommended Actions",
    detailAcknowledgeAction: "Acknowledge",
    detailAcknowledging: "Acknowledging...",
    detailAcknowledged: "Acknowledged.",
    detailRecordActionTaken: "Record Action Taken",
    detailRecordingActionTaken: "Recording...",
    detailActionTakenRecorded: "Action recorded.",
    detailCommentLabel: "Comment",
    detailCommentPlaceholder: "Describe the action taken...",
    detailLinkRecommendedActionLabel: "Link to a recommended action (optional)",
    detailLinkRecommendedActionNone: "No specific action",
    detailRecordOutcome: "Record Outcome",
    detailRecordingOutcome: "Recording...",
    detailOutcomeRecorded: "Outcome recorded.",
    detailOutcomePlaceholder: "What happened...",
    detailEventActorTemplate: "{role}",
  },
  outcomes: {
    title: "Health Outcomes",
    subtitle: "Real-world data as it's reported — the forecast-verification store (Section E)",
    formTitle: "Enter a New Outcome",
    formRegion: "Woreda",
    formDisease: "Disease / Condition",
    formDiseasePlaceholder: "e.g. Cholera, Severe Acute Malnutrition (SAM)",
    formPeriodStart: "Period Start",
    formPeriodEnd: "Period End",
    formCaseCount: "Case Count",
    formAdmissionCount: "Admission Count",
    formDeathCount: "Death Count",
    formConfirmed: "Threshold Confirmed",
    formConfirmedUnspecified: "Unspecified",
    formConfirmedYes: "Confirmed",
    formConfirmedNo: "Not confirmed",
    formConfirmationBasis: "Confirmation Basis",
    formConfirmationBasisPlaceholder: "e.g. IPC Phase 4, Cholera outbreak declared by Zonal Health Office",
    formDataSource: "Data Source",
    formDataSourcePlaceholder: "e.g. PHEM weekly report",
    formSourceReference: "Source Reference (optional)",
    formReportedAt: "Report Date (optional)",
    formNotes: "Notes (optional)",
    submit: "Record Outcome",
    submitting: "Recording...",
    success: "Outcome recorded successfully.",
    csvImportTitle: "CSV Import (Multiple Rows at Once)",
    csvImportHint:
      "Paste CSV text with a header row: region,disease,period_start,period_end,case_count,admission_count,death_count,confirmed,confirmation_basis,data_source,source_reference,reported_at,notes",
    csvImportPlaceholder: "region,disease,period_start,period_end,data_source\nKebri Beyah,Cholera,2026-07-01,2026-07-07,PHEM weekly report",
    csvImportSubmit: "Import CSV",
    csvImportSubmitting: "Importing...",
    csvImportSuccessTemplate: "{count} row(s) imported.",
    csvImportSkippedTemplate: "{count} row(s) skipped:",
    tableTitle: "Recorded Outcomes",
    filterRegion: "Woreda",
    filterAllRegions: "All Woredas",
    filterDisease: "Disease",
    filterDiseasePlaceholder: "Search disease...",
    filterDate: "Date (within period)",
    applyFilters: "Apply Filters",
    tableWoreda: "Woreda",
    tableDisease: "Disease",
    tablePeriod: "Period",
    tableCases: "Cases",
    tableAdmissions: "Admissions",
    tableDeaths: "Deaths",
    tableConfirmed: "Confirmed",
    tableSource: "Source",
    tableEnteredAt: "Entered",
    empty: "No outcomes recorded yet. It's normal for this table to stay empty until real surveillance data is available.",
    unspecified: "Unspecified",
  },
  advisor: {
    title: "AI Advisor",
    disclaimer:
      "Answers only from the ingested protocol sources (WHO, Sphere, etc). Does not give individual patient dosing advice.",
    placeholder: "Ask a health protocol question...",
    send: "Send",
    sending: "Sending...",
    emptyState: "Ask a health protocol question, for example:",
    exampleQuestions: [
      "What are the first steps in treating AWD?",
      "What are the signs of child malnutrition?",
      "What are the warning signs of cholera?",
    ],
    sourcesLabel: "Sources",
    errorMessage: "Something went wrong. Please try again.",
    unavailableMessage: "The advisor is temporarily unavailable. Please try again later.",
  },
  advisories: {
    title: "Advisory Generator",
    subtitle: "Select a woreda to generate an advisory from its current confirmed situation",
    frameworkFraming: "The warning-dissemination layer — EW4All Pillar 3.",
    selectRegion: "Woreda",
    selectRegionPlaceholder: "Select a woreda...",
    generate: "Generate Advisory",
    generating: "Generating...",
    regenerate: "Regenerate",
    noData: "No confirmed hazard/health data for this woreda yet — nothing to generate an advisory from.",
    escalated: "Generation failed validation and was escalated for review. Please try again.",
    rulesPendingCodesign: "Hazard rules for this region are pending national co-design — advisories can't be generated yet.",
    errorMessage: "Something went wrong. Please try again.",
    formatWhatsapp: "WhatsApp",
    formatRadio: "Radio Script",
    formatMemo: "Official Memo",
    draftBadge: "Draft",
    publishedBadge: "Published",
    draftBanner: "Draft — not published yet. Approve to publish.",
    publishedBanner: "Published and live.",
    approverNameLabel: "Approver name",
    approverNamePlaceholder: "e.g. Fatima Ali, Health Officer",
    approveButton: "Approve & Publish",
    approving: "Approving...",
    approveSuccess: "Advisory approved and published.",
    viewPublicPage: "Open public page",
    copyLink: "Copy link",
    linkCopied: "Link copied!",
    generateAdminOnly: "Only admins can generate new advisories.",
    approveWrongRegion: "You can only approve advisories for your assigned region.",
    noRegionAssigned: "Your account has no assigned region yet. Contact an admin.",
  },
  publicAdvisory: {
    draftNotice: "This advisory has not been published yet.",
    notFound: "This advisory could not be found or hasn't been published.",
    switchLanguage: "View in another language",
    generatedBy: "Generated by",
    publishedOn: "Published",
    officialLabel: "Official Advisory",
    approvedByLabel: "Approved by",
    printLabel: "Print",
  },
  outlook: {
    title: "Weekly Climate-Health Outlook",
    scopeBadge: "Ethiopia's Somali Region",
    subtitle: "A weekly bulletin for Ethiopia's Somali Region, from data already on record. Pilot districts in Kenya, Uganda and South Africa are not included — their hazard rules are still in national co-design.",
    generate: "Generate this week's outlook",
    generating: "Generating...",
    alreadyExists: "This week's outlook has already been generated — shown below.",
    noData: "Not enough data on record yet to generate an outlook.",
    escalated: "AI generation failed and was escalated for review.",
    errorMessage: "Something went wrong.",
    draftBanner: "Draft — not yet approved",
    publishedBanner: "Published",
    approverNameLabel: "Approver name",
    approverNamePlaceholder: "Enter your name",
    approveButton: "Approve",
    approving: "Approving...",
    approveSuccess: "Approved and published.",
    viewPublicPage: "View shareable page",
    copyLink: "Copy",
    linkCopied: "Copied",
    generateAdminOnly: "Only admins can generate a new outlook.",
    listTitle: "Past Outlooks",
    periodTemplate: "{start} to {end}",
    noOutlooksYet: "No outlooks generated yet.",
    totalWoredasTemplate: "{count} woredas monitored",
    hazardPictureTitle: "Regional Hazard Picture",
    highestRiskTitle: "Highest-Risk Woredas",
    noHighestRisk: "No woreda is currently above watch level.",
    changesTitle: "Changes Since Last Week",
    noChanges: "No woreda changed hazard level or shifted out of its normal rainfall/vegetation range this week.",
    methodCaveatsTitle: "Note: A Data/Methodology Change Fell Within This Period",
    levelChangeTemplate: "{region}: {from} → {to}",
    anomalyShiftTemplate: "{region} ({variable}): {from} → {to}",
    rainfallVariableLabel: "rainfall",
    ndviVariableLabel: "vegetation",
    healthRisksTitle: "Anticipated Health Risks",
    noHealthRisks: "No anticipated health risks on record.",
    citedRulesTemplate: "Cited: {codes}",
    actionsTitle: "Recommended Preparedness Actions",
    noActions: "No specific preparedness actions unlocked this week.",
    dataVintageTitle: "Data Sources & Vintage",
    uncertaintyNote: "This outlook is a summary of already-recorded data — see the sources and vintage above to judge how current each figure actually is.",
    formatTabsTitle: "Formats",
  },
  publicOutlook: {
    notFound: "This outlook could not be found or hasn't been published.",
    printLabel: "Print",
    officialLabel: "Official Outlook",
    publishedOn: "Published",
    approvedByLabel: "Approved by",
    generatedBy: "Generated by",
    periodTemplate: "Reporting period: {start} to {end}",
  },
  publicOutlooks: {
    title: "Weekly Climate-Health Outlooks",
    scopeBadge: "Ethiopia's Somali Region",
    subtitle: "Published bulletins summarizing the climate-health risk picture across Ethiopia's Somali Region. Pilot districts in Kenya, Uganda and South Africa are not included.",
    emptyTitle: "No outlooks published yet",
    emptyBody: "The first approved bulletin will appear here.",
    periodTemplate: "{start} to {end}",
    publishedOnLabel: "Published",
    approvedByRoleTemplate: "Approved by: {role}",
    readMoreCta: "Read the full bulletin →",
    backLink: "Back to Home",
  },
  auth: {
    title: "Sign in to Degdeg",
    emailLabel: "Email",
    emailPlaceholder: "you@example.com",
    sendLink: "Send magic link",
    sending: "Sending...",
    checkEmail: "Check your email — we sent you a sign-in link.",
    inviteOnly: "Access is by invitation only. If you need access, ask the Degdeg team for an invitation.",
    noAccount: "There is no active account for this email. If you were invited, open the link in the invitation email first. Otherwise, ask the Degdeg team for an invitation.",
    inviteLinkFailed: "This invitation link has expired or was already used. Try signing in with your email below. If that doesn't work, ask for a new invitation.",
    signIn: "Sign in",
    signOut: "Sign out",
    roles: {
      admin: "Admin",
      health_officer: "Health Officer",
      drm: "DRM Officer",
      viewer: "Viewer",
    },
  },
  nav: {
    dashboard: "Dashboard",
    advisor: "Advisor",
    advisories: "Advisories",
    outlook: "Weekly Outlook",
    admin: "Admin",
    reviewQueue: "Review Queue",
    aiLogs: "AI Logs",
    actions: "Actions",
    alerts: "Alerts",
    outcomes: "Outcomes",
    frameworks: "Frameworks",
  },
  accessDenied: {
    title: "Access Denied",
    message: "Your account doesn't have permission to view this page.",
    backLink: "Back to Dashboard",
  },
};

/** Kiswahili is a partial, machine-drafted locale -- untranslated leaves resolve to English. See lib/i18n/dictionaries.sw.ts. */
const sw: Dictionary = mergeWithEnglishFallback(en, swOverrides);

export const dictionaries: Record<Language, Dictionary> = { so, en, sw };

/** English baseline, exported for the coverage test and the reviewer hand-off list only. */
export const EN_DICTIONARY = en;

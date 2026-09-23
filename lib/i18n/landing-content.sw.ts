import type { DeepPartial } from "./dictionaries";
import type { LandingContent } from "./landing-content";

/**
 * Kiswahili landing-page copy. MACHINE DRAFT, not reviewed by a native
 * speaker -- see lib/i18n/dictionaries.sw.ts for the full caveat and the
 * terminology decisions, and `npm run i18n:review-list` for the hand-off
 * table.
 *
 * Institution names, framework names and product names (AHRI, KEMRI,
 * Makerere, Wits, EW4All, WHO, WMO, CHIRPS, ICPAC, GloFAS, Open-Meteo,
 * NDVI, HydroRIVERS, UNICEF, Wellcome, Africa CDC) are left in their
 * original form on purpose: they are proper nouns their own institutions
 * use untranslated, and localising them would make them unfindable.
 */
export const swLandingOverrides: DeepPartial<LandingContent> = {
  badge: "Imetengenezwa na AHRI AI Innovation Lab",
  eyebrow: "Mfumo wa Tahadhari ya Mapema wa Tabianchi-Afya Unaotumia GIS na AI",
  heroHeadline: "Tahadhari ya mapema ya tabianchi-afya kwa Afrika Mashariki na Kusini",
  heroSubline:
    "Uchunguzi wa satelaiti wa hali ilivyo sasa, ukiunganishwa na utabiri wa tabianchi na kugeuzwa kuwa athari za kiafya zinazotarajiwa — kabla hatari haijawa dharura. Kila ushauri hutaja kanuni ya itifaki na huidhinishwa na mtu kabla ya kuchapishwa.",
  frameworkKicker: "Imeundwa kwa kuoanishwa na mpango wa Umoja wa Mataifa wa Early Warnings for All",
  scopeLine:
    "Inafanya kazi katika Eneo la Somali nchini Ethiopia. Wilaya shirika zinapatikana Kenya, Uganda na Afrika Kusini.",
  ctaDemo: "Tazama Onyesho la Moja kwa Moja",
  ctaMethodology: "Soma Mbinu Zetu",
  mapPreviewCta: "Tazama dashibodi ya moja kwa moja →",
  mapPreviewFallback: "Onyesho la dashibodi ya moja kwa moja",
  mapPreviewAriaLabel: "Tazama dashibodi ya tabianchi-afya ya moja kwa moja kwa nchi zote nne",
  stats: {
    countriesTemplate: "Nchi {n}",
    districtsTemplate: "Wilaya {n} zinafuatiliwa",
    updatedAgoTemplate: "Tathmini zimesasishwa saa {n} zilizopita",
    updatedNightly: "Tathmini husasishwa kila usiku",
    eoSources: "Vyanzo 4 vya uchunguzi wa satelaiti",
    mapLayers: "Tabaka 7 shirikishi za ramani",
    sources: "Vyanzo 8 vya itifaki za WHO na za kitaifa",
    passages: "Takriban vifungu 2,000 vya itifaki vilivyopangwa",
    weeklyBulletin: "Jarida la Mtazamo wa Kila Wiki wa Tabianchi-Afya",
    approved: "Kila ushauri huidhinishwa na mtu",
  },
  dataSourcesTitle: "Tunategemea Nini",
  dataSourcesIntro:
    "Degdeg haiendeshwi na utabiri mmoja — inaunganisha uchunguzi wa satelaiti wa hali ilivyo sasa na data ya utabiri, ikitumia takwimu halisi za eneo zilizokokotolewa katika mpaka kamili wa kila wilaya, si sehemu moja iliyochukuliwa kama sampuli.",
  dataSources: [
    {
      name: "CHIRPS",
      kind: "Iliyopimwa",
      contribution: "Mvua iliyopimwa na mabadiliko yake",
      cadence: "Kila siku 5 (pentadi)",
    },
    {
      name: "ICPAC Combined Drought Indicator",
      kind: "Iliyopimwa",
      contribution: "Kiashiria Mchanganyiko cha Ukame kutoka kituo cha tabianchi cha kanda kilichoidhinishwa na WMO",
      cadence: "Kila siku 10 (ucheleweshaji wa uchapishaji wa wiki 3–13)",
    },
    {
      name: "FEWS NET eVIIRS NDVI",
      kind: "Iliyopimwa",
      contribution: "Hali ya mimea",
      cadence: "Kila siku 10",
    },
    {
      name: "GloFAS",
      kind: "Utabiri",
      contribution: "Utabiri wa mtiririko wa mto",
      cadence: "Kila siku",
    },
    {
      name: "HydroRIVERS",
      kind: "Jiografia isiyobadilika",
      contribution: "Uainishaji wa kila woreda kuhusu ukaribu na mito",
      cadence: "Isiyobadilika",
    },
    {
      name: "Open-Meteo",
      kind: "Utabiri",
      contribution: "Utabiri wa mvua na joto wa siku 14",
      cadence: "Kila siku",
    },
  ],
  weeklyOutlookTitle: "Mtazamo wa Kila Wiki wa Tabianchi-Afya",
  weeklyOutlookBody:
    "Kila wiki, Degdeg hutengeneza jarida kwa Eneo la Somali nchini Ethiopia linalofupisha picha ya hatari, woreda zenye hatari kubwa zaidi, kilichobadilika tangu wiki iliyopita (kimekokotolewa kutoka kumbukumbu zilizohifadhiwa, si kuulizwa kwa modeli), na hatua za maandalizi zilizotajwa. Linahusu Ethiopia pekee, kwa kuwa kanuni za hatari bado hazijaanza kutumika katika nchi shirika. Jarida hubaki rasimu hadi afisa afya alipoidhinisha.",
  weeklyOutlookCta: "Tazama Mtazamo wa Kila Wiki →",
  problemTitle: "Tatizo",
  problemIntro:
    "Sayansi ya tahadhari ya mapema ina nguvu — lakini mapengo matatu huizuia kuwafikia watu wanaohitaji kuchukua hatua:",
  problemGaps: [
    {
      title: "Pengo la hatua ya mwisho",
      body: "Utabiri mara chache hufika ofisi za afya za wilaya au wahudumu wa afya kwa namna wanayoweza kuitumia — nchini Ethiopia, hiyo inamaanisha Kisomali sahili.",
    },
    {
      title: "Pengo la tabianchi → afya",
      body: "Ramani ya mabadiliko ya mvua haimwambii afisa afya kutarajia kipindi cha hatari ya kipindupindu katika kebele zilizoathiriwa na mafuriko.",
    },
    {
      title: "Pengo la tahadhari → hatua",
      body: "Hata tahadhari zinapofika, hakuna kinachozigeuza kuwa orodha ya maandalizi inayotegemea itifaki.",
    },
  ],
  howItWorksTitle: "Inavyofanya Kazi",
  howItWorksIntro:
    "Hatua nne, kila moja ikiwa na dhamana wazi ya kukaguliwa na binadamu — kutaja kanuni na idhini ya binadamu havirukwi kamwe.",
  howItWorksSteps: [
    {
      title: "1. Tafsiri",
      body: "AI huchambua ishara kadhaa za uchunguzi wa satelaiti pamoja na data ya utabiri — mvua iliyopimwa, hali ya mimea, kiashiria cha ukame, na mtiririko wa mto — na hutoa tathmini ya hatari yenye daraja: kiwango, uhakika, na maelezo yake.",
      pillar: "EW4All Nguzo ya 2 — Data ya Utabiri",
    },
    {
      title: "2. Tarajia",
      body: "Tathmini hukaguliwa dhidi ya kanuni 15 zilizohakikiwa za athari za tabianchi → afya. Kila hatari inayotarajiwa lazima itaje kanuni inayolingana — matokeo yasiyotaja kanuni hukataliwa, hayachapishwi.",
      pillar: "EW4All Nguzo ya 1 — Maarifa ya Hatari",
    },
    {
      title: "3. Shauri",
      body: "AI huandaa rasimu ya ushauri — ujumbe wa WhatsApp, hati ya redio, na waraka rasmi — ikitegemea tu hatari zilizotajwa hapo juu, kwa Kisomali na Kiingereza.",
      pillar: "EW4All Nguzo ya 3 — Usambazaji wa Tahadhari",
    },
    {
      title: "4. Idhinisha",
      body: "Hakuna kinachochapishwa kiotomatiki. Afisa afya au msimamizi hupitia na kuidhinisha kila ushauri kabla haujafika wilayani.",
      pillar: "EW4All Nguzo ya 4 — Maandalizi na Majibu",
    },
  ],
  credibilityTitle: "Kwa Nini Unaweza Kuiamini",
  credibilityIntro:
    "\"Inayotumia AI\" haimaanishi isiyowajibika. Kanuni nne zisizobadilika huifanya mtiririko mzima kukaguliwa mwanzo hadi mwisho:",
  credibilityPoints: [
    {
      title: "Kutegemea ushahidi, si kubuni",
      body: "Kila hatari ya kiafya inayotarajiwa lazima itaje kanuni ya athari iliyohakikiwa, na muda wake lazima uwe ndani ya kipindi cha kanuni hiyo — matokeo yasiyo na msingi hukataliwa moja kwa moja.",
    },
    {
      title: "Uthibitishaji uliopangwa",
      body: "Kila matokeo ya AI huthibitishwa dhidi ya muundo mkali. Matokeo yasiyo sahihi hujaribiwa tena mara moja, kisha hupelekwa kwa mapitio ya binadamu — hayachapishwi kimyakimya kamwe.",
    },
    {
      title: "Uhakika pamoja na binadamu katika mzunguko",
      body: "Tathmini zenye uhakika mdogo au za kiwango cha dharura huzuiliwa kiotomatiki zisionekane hadharani hadi binadamu athibitishe.",
    },
    {
      title: "Kumbukumbu kamili za ukaguzi",
      body: "Kila wito wa AI — maagizo, modeli, jibu, matokeo ya uthibitishaji — huhifadhiwa. Kumbukumbu hiyo ndiyo kiambatisho cha mbinu kwa ukaguzi wa kina.",
    },
  ],
  audienceTitle: "Imejengwa kwa Wafadhili na Washirika",
  audienceBody:
    "Degdeg imejengwa kwa mazungumzo na wafadhili kama UNICEF na Wellcome, na na mamlaka za afya za kitaifa katika muungano wote — mfumo unaowajibika, unaoweza kukaguliwa na kuthibitishwa, si onyesho jingine tu la AI.",
  backedByLabel: "Imetengenezwa Na",
  backedByText:
    "Degdeg imetengenezwa na AI Innovation Lab katika Armauer Hansen Research Institute (AHRI), taasisi ya kitaifa ya utafiti wa kibaolojia-tiba ya Ethiopia. AHRI inaongoza CHOICE — Coalition for Health AI Innovation and Ethics, mpango wa Africa CDC — na uongozi wa Lab ni mwanachama mtaalamu wa muungano huo na yuko katika Kikundi Kazi cha Kiufundi cha Programu za AI katika Afya cha Kitaifa cha Ethiopia. Degdeg inajiunga na kundi lililopo la AI-PRESCRIBER, SUSTAIN-AI ECG, AI-HEALS AMR, na AI4GMP, pamoja na ushirikiano wa kimataifa na Makerere University AI Health Lab na MI4People.",
  guidedByLabel: "Inaongozwa na Mifumo ya Kimataifa",
  guidedByCta: "Tazama mifumo yote →",
  coverage: {
    title: "Maeneo Yanayohusika",
    intro:
      "Tabaka za data za uchunguzi wa satelaiti huingizwa na kuonyeshwa kwa kila wilaya iliyo hapa chini. Viwango vya hatari na ushauri hutolewa tu pale ambapo kanuni za hatari za kitaifa zimekubaliwa na taasisi shirika — kwa sasa, ni Ethiopia pekee.",
    statusOperational: "Inafanya kazi",
    // Literal on purpose -- must not read as "there is no risk here".
    statusPending: "Data inapatikana · kanuni ziko kwenye ubunifu-shirikishi",
    districtCountTemplate: "{n} kwa jumla",
    unitLabel: "Ngazi ya utawala",
  },
  consortium: {
    title: "Muungano",
    intro:
      "Degdeg imejengwa na muungano wa nchi nne. Taasisi shirika hubuni kwa pamoja kanuni za hatari za nchi zao; hakuna kanuni inayotumika kwa wilaya za nchi kabla ya hapo kukubaliwa.",
    leadLabel: "Kiongozi",
    members: [
      { institution: "Armauer Hansen Research Institute", country: "Ethiopia", isLead: true },
      { institution: "Kenya Medical Research Institute (KEMRI)", country: "Kenya" },
      { institution: "Makerere University", country: "Uganda" },
      { institution: "University of the Witwatersrand", country: "Afrika Kusini" },
    ],
  },
  footer: {
    ahriTagline: "Armauer Hansen Research Institute",
    frameworkStatement: "Imeundwa kwa kuoanishwa na Early Warnings for All, WHO, na WMO →",
    methodology: "Mbinu",
    frameworks: "Mifumo na Viwango",
    contact: "Wasiliana nasi",
  },
};

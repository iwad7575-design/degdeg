import type { Language } from "./dictionaries";

export type MethodologyContent = {
  title: string;
  intro: string[];
  frameworkMapTitle: string;
  frameworkMapIntro: string;
  /** href may be a same-page anchor ("#levels") or a /frameworks#<id> deep link -- whichever is where the fuller detail actually lives. */
  frameworkMapRows: { capability: string; frameworkElement: string; href: string }[];
  sections: { id?: string; heading: string; body: string[] }[];
  /**
   * Dated public corrections, newest first, shown at the top of the "data-sources"
   * section. Append-only: add a new one, never edit or remove a published one.
   */
  corrections: { id: string; heading: string; body: string[] }[];
  /**
   * Rendered inside the section whose id is "data-sources" -- MethodologyPage.tsx
   * special-cases that id to insert this table between the section's first
   * body paragraph (the intro) and the rest (the honesty caveats).
   */
  dataSourcesTable: {
    name: string;
    resolution: string;
    cadence: string;
    latency: string;
    licence: string;
    method: string;
  }[];
  dataSourcesTableHeaders: {
    source: string;
    resolution: string;
    cadence: string;
    latency: string;
    licence: string;
    method: string;
  };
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
    {
      capability: "Xogta Earth Observation (CHIRPS, ICPAC, NDVI, GloFAS) oo loo rogay tilmaamayaal heer-degmo ah",
      frameworkElement: "EW4All Qaybta 1 — Aqoonta Khatarta",
      href: "/frameworks#ew4all",
    },
  ],
  corrections: [
    {
      // TODO(so): translator review -- public correction.
      id: "correction-2026-12-27",
      heading: "Sixitaan, 27 Disembar 2026",
      body: [
        "Laga bilaabo 8 ilaa 27 Disembar 2026, qiimeynta abaarta ee Degdeg waxay isticmaashay xog roob oo duugowday. Xogtu waxay ku saabsanayd 21–25 Nofembar, laakiin qiimeynadu inta badan waxay ku sheegeen inay dhowayd.",
        "Muddadaas waxaa la daabacay 125 qiimeyn oo abaareed oo heerka 'digniin sare' ah, kuwaas oo ku saabsan 12 degmo oo ka tirsan Gobolka Soomaalida ee Itoobiya: Afdem, Dhunyar, Dolo Ado, Dolobay, Erer (SM), God-God, Gursum (SM), Haroreys, Jigjiga town, Kebribeyah, Shinile, iyo Tuliguled. Waxaa laga yaabaa inay abaarta ka badbadiyeen. Fadlan ha ku tiirsanaan iyaga oo keliya.",
        "Xogta roobka waxaa la cusboonaysiiyay 27 Disembar. Qiimeynadii la daabacay waa la hayaa, waxna lagama beddelin.",
      ],
    },
  ],
  sections: [
    {
      heading: "Afarta Marxaladood",
      body: [
        "1. Fasirid — Marxaladan, AI-gu wuxuu ka fikiraa dhowr xog oo la arkay (satellite Earth Observation) iyo saadaal labadaba: roobka la arkay (CHIRPS), xaalada dhirta (NDVI), Tilmaanta Abaarta ee Isku-darka ah ee ICPAC, qulqulka webiyada ee la saadaaliyay (GloFAS, degmooyinka webiyada ku yaal oo keliya), iyo saadaasha cimilada ee 14-ka maalmood ee soo socda (Open-Meteo). Wuxuu soo saaraa laba qiimeyn khatar oo madax-bannaan degmo kasta, mar kasta oo la socodsiiyo — mid abaarta, mid daadka — mid kasta oo leh heerkeeda (hooseysa, digniin, digniin sare, xaalad degdeg ah), kalsoonideeda, sabab si qoran loo sharxay, iyo liiska ilaha xogta ee dhab ahaantii loo isticmaalay. Qiimeynta daadku waxay wataa xaddid adag: xisaabinta xadka muddada-soo-noqnoqda (return-period thresholds) ee GloFAS wali lama dhisin, sidaas darteed kalsoonida qiimeynta daadku marnaba kama badnaan karto 'hooseysa,' sababteeduna waa in la sheego si cad in xisaabintaasi wali la sugayo. Tilmaanta Abaarta ee ICPAC iyo NDVI-ga marnaba lama isticmaalo qiimeynta daadka.",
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
        "Salaysnaan, ma aha isha been abuurka: Marxalada 2aad iyo 4aad midna kuma qori karaan tixraac aan la baari karin. Wixii aan ku salaysnayn xeerarka la baaray ama xogta la xaqiijiyay ayaa si toos ah loo diidaa. Laga bilaabo 27 Disembar 2026, koodhku wuxuu sidoo kale hubiyaa in xeerka la xigtay uu khuseeyo xaaladda: nooca khatartu waa inuu ku habboon yahay, heerkuna waa inuu gaaraa heerka xeerku u baahan yahay, abaartuna waa inay socotay muddada uu xeerku shardiyay. Xeerarka qaar waxay u baahan yihiin wax aan Degdeg xog ka hayn, sida barakac ama xoolo xaaladdoodu liidato. Kuwaas waxaa lagu muujiyaa “waa la malaynayaa”, lagumana sheego wax la xaqiijiyay. Ka hor taariikhdaas, khataraha caafimaadka sidan looma hubin jirin. Qaarkood waxay xigteen xeerar aan heerkoodii la gaarin, tusaale xeer loogu talagalay abaar heerka “Digniin Sare” ah oo la xigtay iyadoo heerku ahaa “Digniin” (jaalle). 4,434 jeer oo xeer la xigtay 1–27 Disembar, 3,738 ka mid ah ma ay gudbi lahayn hubintan. Diiwaannadaas waa la hayaa, lamana beddelin.",
        "Xaqiijin qaab go'an: Jawaab kasta oo AI-gu soo saaro waxaa lagu hubiyaa qaab go'an oo tiknoolajiyad ah (isticmaalka 'zod schema'). Kuwa aan sax ahayn hal jeer ayaa dib loo isku dayaa; haddii ay wali khaldan yihiin, waxaa loo gudbiyaa 'Safka Baaritaanka' — oo maamulayaashu ku arki karaan boggga maamulka — halkii la iska indho-tiri lahaa ama si toos ah loo aqbali lahaa.",
        "Kormeer bini'aadam oo digniin sare kasta ah: Qiimeynta heerka hooseysa ama digniin si toos ah ayaa loo daabacaa. Qiimeyn kasta oo heerka digniin sare ama xaalad degdeg ah looma muujiyo dadweynaha, kalsoonida AI-gu ha ahaato waxay ahaato ha ahaatee, ilaa maamule ama Sarkaal Caafimaad uu ka xaqiijiyo (oo daabaco) ama ka diido (oo sii qariyo) bogga maamulka. Labada go'aanba, iyo qofka go'aamiyay, si joogto ah ayaa loo diiwaangeliyaa. Inta qiimeyntu sugayso, khariidadda dadweynuhu waxay muujisaa heerkii ugu dambeeyay ee la daabacay ee degmadaas, taariikhdiisa, iyo calaamadda “Cusboonaysiin sugaysa dib-u-eegis”. Xeerkani wuxuu bilaabmay 27 Disembar 2026. Taariikhdaas ka hor, waxaa dib-u-eegis sugi jiray oo keliya digniinta sare iyo xaaladda degdegga ah ee kalsoonida AI-gu hooseysay; inta kale waa la daabici jiray dib-u-eegis la'aan. Ogeysiisyada oo dhammina waa qabyo ilaa la ansixiyo.",
        "Diiwaangelin Buuxda: Wicitaan kasta oo AI ah — talada la siiyay, jawaabta cad, iyo natiijada xaqiijinta — waxaa lagu kaydiyaa diiwaan aan la beddeli karin. Diiwaankani waa raad-raaca hubinta ee deeqda maalgelinta, mana aha wax lagu daray dabadeed. Tani ma aha kaliya mabda' naqshadeed — diiwaanka lafteeda waxaa lagu arki karaa bogga maamulka (kaliya doorka Maamule, sababtoo ah talooyinku waxay yeelan karaan faahfaahin gudaha ah), oo lagu kala-saari karo marxalad, degmo, iyo natiijada xaqiijinta.",
      ],
    },
    {
      heading: "Kormeerka Bini'aadamka",
      body: [
        "Nidaamku wuxuu leeyahay afar door oo kala duwan: Maamule (awood buuxda), Sarkaal Caafimaad (wuxuu ansixin karaa ogeysiisyada gobolkiisa), Sarkaal Maareynta Masiibada, iyo Daawade (akhris kaliya).",
        "Qiimeyn khatar kasta oo heerka digniin sare ama xaalad degdeg ah looma muujiyo dadweynaha ilaa maamule ama Sarkaal Caafimaad uu xaqiijiyo ama diido, kalsoonida AI-gu ha ahaato waxay ahaato ha ahaatee. Qiimeynta hooseysa ama digniin si toos ah ayaa loo daabacaa. Ogeysiisyada AI-gu qoro waxay ahaanayaan qabyo ilaa Sarkaal Caafimaad (gobolkiisa) ama Maamule (meel kasta) ay ansixiyaan — taariikhda ansixinta iyo qofka ansixiyay labaduba waa la diiwaangeliyaa.",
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
      heading: "Sokeeyaha Toddobaadlaha ah ee Caafimaad-Cimilada",
      body: [
        "Todobaad kasta, Degdeg wuxuu soo saaraa warbixin gobol oo koobaysa xaalada khatarta ee dhan, degmooyinka ugu halista badan, isbeddellada tan iyo toddobaadkii hore, khatarrada caafimaad ee la filayo (mid kasta oo tixraacaysa xeer la xaqiijiyay), talooyin diyaargarow, iyo bayaan cad oo ku saabsan hubanti la'aanta iyo taariikhda xogta ilo kasta. Sida ogeysiisyada, warbixintu waxay ku qoran tahay Af-Soomaali iyo Ingiriisi labadaba, waana qabyo ilaa sarkaal caafimaad ay ansixiyo.",
        "Qaybta 'Isbeddellada Todobaadkii hore' waxaa laga xisaabiyaa diiwaanka taariikhiga ah ee la kaydiyay (hazard_states, oo aan waligeed la tirtirin) — heerka degmo kasta ee maanta ayaa lala barbardhigaa heerkii ugu dambeeyay ee la xaqiijiyay bilowga muddada warbixinta, mana laga weydiiyo AI-ga inuu xasuusto.",
        "Isbarbardhig daacad ah: haddii isbeddel habraac/farsamo (tusaale, ilo xog cusub oo la daray, ama isbeddelka xisaabinta CDI ee ICPAC ee laga guuray hal-bar loo guuro celceliska juqraafiga ah) uu ku dhex jiro muddada la isbarbardhigayo, nidaamku si toos ah ayuu u ogaadaa taas (diiwaanka isbeddellada habraaca, lib/ai/grounding-method-changes.ts) wuxuuna warbixinta ku daraa digniin cad oo sheegaysa in qayb ka mid ah isbeddelka la arkay laga yaabo inay ka imaanayso xog cusub oo la helay, ee aan ahayn xaalad cimilo oo dhab ah oo isbedelaysa — halkii loo bandhigi lahaa isbeddel cimilo oo saafi ah oo aan sax ahayn.",
      ],
    },
    {
      id: "data-sources",
      heading: "Ilaha Xogta",
      body: [
        "Ilo kasta oo Earth Observation ah (CHIRPS, ICPAC, NDVI, GloFAS) waxaa lagu soo geliyaa hawl la qorsheeyay (Python + GitHub Actions), oo aan ku shaqaynayn Vercel, sababtoo ah soo dejinta raster-ka iyo xisaabinta juqraafiga (zonal statistics) way ka baxsan tahay xadka wakhtiga ee Vercel. Hawl kasta waxay diiwaangelisaa wicitaankeeda — guuleystay iyo guul-darreystaba — si loo hubiyo in la socodku joogto yahay. Ilaha oo dhan waxay isticmaalaan celceliska juqraafiga saxda ah (zonal mean) ee ka dhacda gobolka degmada oo dhan, ee aan ahayn hal barta udub-dhexaadka oo keliya.",
        "Xogta gacanta loo geliyay: Warbixinno kale oo ka socda ICPAC, FEWS NET, iyo DPPB (aan ahayn ilaha kor lagu sharaxay ee si toos ah loo soo geliyo) waxaa boggga maamulka lagu geliyaa gacan ahaan marar dhif ah.",
        "Dukumentiyada Protocol-ka: Hagayaasha WHO, heerarka Sphere, iyo qaacidooyinka caafimaadka qaranka waxaa la geliyaa PDF-yo, kadibna la jajabiyaa oo la keydiyaa si kaaliyaha AI-ga uu u tixraaco.",
        "Baaritaanka macquulnimada (plausibility): GloFAS oo keliya ayaa hadda leh baaritaan macquulnimo oo cad — akhris kasta waxaa lala barbardhigaa celceliska muddada dheer ee webiga; kuwa aan macquul ahayn (tusaale, xisaab aad u hooseysa ama aad u sarreysa) waxaa lagu calaamadaa laguna keydiyaa diiwaanka baaritaanka, laakiin waxaa laga saaraa calaamadda AI-ga la geliyo — sidii aan lahayn wax akhris ah, halkii loo daynayn sidii akhris dhab ah. Ilaha kale wali kama jiraan baaritaan macquulnimo oo la mid ah, kalsooniyaha lagu qeexayo waa kalsooni caadi ah oo la fiirinayo, mana aha la faafin.",
        "Muhiim: Tilmaanta Abaarta ee ICPAC, CHIRPS, iyo NDVI waxaa loo isticmaalaa qiimeynta abaarta oo keliya, mana lagu beddesho Open-Meteo — waa lakab kaladhow oo lagu daray. GloFAS waxaa loo isticmaalaa qiimeynta daadka oo keliya, oo ku koobnaan degmooyinka webiyada ku yaal; xisaabinta xadka muddada-soo-noqnoqda (return-period thresholds) wali lama dhisin, sidaas darteed kalsoonida qiimeynta daadku marnaba kama badnaan karto 'hooseysa'.",
        "Roobka xilliga qalalan: Meelaha 5 maalmood gudahood caadiyan ay ka da'aan wax ka yar 3 mm, farqi aad u yar ayaa u ekaan kara boqolley weyn. Meelahaas Degdeg ma isticmaasho boqolleyda roobka marka loo eego caadiga, waxayna muujisaa milimitirka oo keliya. Marka caadigu yahay 3–5 mm, boqolleyda waxaa lagu calaamadeeyaa mid aan la isku halleyn karin, marnabana ma noqoto sababta keliya ee heer abaareed. Xadadkan waa kuwo Degdeg u gaar ah oo laga dejiyay xogteeda; ma aannan helin heer la daabacay oo loo raaco. Qiimaynaha abaarta waxay ka dhaqan galayaan 28 Disembar 2026.", // TODO(so): translator review
        "Wadarta xilli-roobaadka: Meelaha aan boqolleyda 5-ta maalmood la isku halleyn karin, Degdeg wuxuu sidoo kale eegaa wadarta roobka xilli-roobaadkii weynaa ee ugu dambeeyay ee degmada (Maarso–Maajo, Luulyo–Sebtembar ama Oktoobar–Disembar) marka loo eego caadiga 1991–2020. Xilli-roobaad waa mid weyn haddii uu caadiyan keeno ugu yaraan 15% roobka sannadka. Haddii roobkiisu ka yaraa 75% caadiga, keligiis wuxuu taageeri karaa heerka labaad ee afarta heer (Watch), laakiin marnaba ma taageeri karo heerka saddexaad (Warning) ama ka sarreeya. Haddii akhris ka maqan yahay, wadarta lama xisaabiyo. Doorashada xilliga iyo labada xad (15% iyo 75%) waa kuwo Degdeg u gaar ah oo laga dejiyay xogteeda, mana aha heer la daabacay. Waxay dhaqan galayaan 28 Disembar 2026.", // TODO(so): translator review
      ],
    },
    {
      heading: "Xaddidaadaha Hadda iyo Waxa Xiga",
      body: [
        "Si daacad ah: qoyaanka carrada (soil moisture) iyo heerkulka dhulka (land surface temperature) wali lama isku darin xogta la isticmaalo — labadaba waa ilo la aqoonsaday laakiin wali lama dhisin.",
        "Xisaabinta xadka muddada-soo-noqnoqda (return-period thresholds) ee GloFAS wali lama dhisin — soo dejinta xogta taariikhiga ah ee loo baahan yahay si loo xisaabiyo waa la joojiyay si ula kac ah (mana aha mid la iska daayay), waana hawl mustaqbal aan kaydka bilowga ah ka baxsanayn.",
        "Xaddadka daadka ee la arkay (observed flood extent, tusaale Copernicus GFM) wali lama soo gelin — waxaa la qiimeeyay laakiin la dib-u-dhigay, sababtoo ah waxay u baahan tahay aqoonsi kale oo dheeraad ah, waxayna ugu habboonaan lahayd xaqiijinta saadaasha (verification) marka ay xogtaas la ururiyo, ee aan ahayn wadanuu-jeexa ogeysiiska hore ee hadda socda.",
        "Miisaaminta nabar-qabashada/soo-gaadhista (vulnerability/exposure weighting) wali lama dhisin — khatarta la filayo waxay ku salaysan tahay khatarta cimilada oo keliya.",
        "Nidaamka gelitaanka (autha) ayaa dhawaan la dhisay. Awoodaha door kasta (Maamule, Sarkaal Caafimaad, iwm) waxaa lagu qeexaa dukumentiga xogta, laakiin bogga maareynta isticmaalayaasha wali lama dhisin — maamulayaashu waa inay si toos ah u bedelaan doorka isticmaale ee dukumentiga xogta.",
        "Taariikhda saadaasha (heerarka khatarta ee la diiwaangeliyay hore) waa la kaydiyaa oo waligeed lama tirtiro. Hadda waxaa jira kayd u gaar ah oo lagu diiwaangelinayo waxa dhabta ahaan dhacay (tirada kiisaska, la seexinta, dhimashada, ama xaqiijinta xaalado sida qaraxa cudurka ama IPC) si loo baaro sida saadaashu u sax ahayd. Kaydkani wuxuu hadda faaruq yahay — taasi waa caadi. Weli lama daabicin, mana daabici doonno, tiro-koob (%) sax ahaanshaha saadaasha ilaa xog dhab ah oo ku filan oo la ururiyo laga sameeyo xisaabin la isku halayn karo.",
      ],
    },
  ],
  dataSourcesTable: [
    {
      name: "Open-Meteo",
      resolution: "Bar (point)",
      cadence: "Maalin kasta",
      latency: "Toos ah",
      licence: "Furan, bilaash",
      method: "Wicitaan API oo toos ah",
    },
    {
      name: "Tilmaanta Abaarta ee ICPAC",
      resolution: "~1.1km",
      cadence: "10 maalmood",
      latency: "3–13 toddobaad",
      licence: "CC BY 4.0",
      method: "Celcelis juqraafi ah (zonal mean)",
    },
    {
      name: "CHIRPS",
      resolution: "~5.5km",
      cadence: "5 maalmood (pentad)",
      latency: "~2 maalmood",
      licence: "Furan, bilaash",
      method: "Celcelis juqraafi ah (zonal mean)",
    },
    {
      name: "NDVI (FEWS NET eVIIRS)",
      resolution: "375m",
      cadence: "10 maalmood",
      latency: "~1 maalin (bilow), wax ka beddelan ilaa 30 maalmood",
      licence: "Milk-guud (public domain)",
      method: "Celcelis juqraafi ah (zonal mean)",
    },
    {
      name: "GloFAS",
      resolution: "~5.5km",
      cadence: "Maalin kasta",
      latency: "Toos ah (saadaal +24 saac)",
      licence: "Furan, bilaash (xisaab diiwaangelin u baahan)",
      method: "Ugu badnaan 5×5 unug oo isku dhow (neighborhood max)",
    },
    {
      name: "HydroRIVERS",
      resolution: "Juqraafi",
      cadence: "Mid go'an (lama beddesho)",
      latency: "N/A",
      licence: "Furan, xaq-sheegasho loo baahan yahay",
      method: "Isku-xirid juqraafi oo hal mar la sameeyay",
    },
  ],
  dataSourcesTableHeaders: {
    source: "Isha",
    resolution: "Kala-fogaanta",
    cadence: "Inta u dhaxaysa",
    latency: "Dib-u-dhaca dhabta ah",
    licence: "Ruqsadda",
    method: "Habka",
  },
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
    {
      capability: "Earth-observation processing (CHIRPS, ICPAC, NDVI, GloFAS) into woreda-level indicators",
      frameworkElement: "EW4All Pillar 1 — risk knowledge",
      href: "/frameworks#ew4all",
    },
  ],
  corrections: [
    {
      id: "correction-2026-12-27",
      heading: "Correction, 27 December 2026",
      body: [
        "From 8 to 27 December 2026, Degdeg's drought assessments used out-of-date rainfall data. The rainfall was from 21–25 November, but the assessments usually described it as recent.",
        "During that time, 125 drought warnings were published for 12 woredas in the Somali Region of Ethiopia: Afdem, Dhunyar, Dolo Ado, Dolobay, Erer (SM), God-God, Gursum (SM), Haroreys, Jigjiga town, Kebribeyah, Shinile and Tuliguled. They may overstate drought. Please do not rely on them alone.",
        "The rainfall data was updated on 27 December. The published assessments are kept on record and have not been changed.",
      ],
    },
  ],
  sections: [
    {
      heading: "The Four-Stage Pipeline",
      body: [
        "1. Interpret — In this stage, the AI reasons over multiple satellite-derived Earth-observation signals together with forecast data: observed rainfall (CHIRPS), vegetation condition (NDVI), ICPAC's Combined Drought Indicator, forecast river discharge (GloFAS, riverine woredas only), and the 14-day rainfall/temperature forecast (Open-Meteo). It produces two independent structured hazard assessments per woreda, every run — one for drought, one for flood — each with a severity level (low, watch, warning, emergency), a confidence rating, explicit written reasoning, and a list of exactly which data sources actually informed it. Flood assessments carry a hard constraint: return-period thresholds for GloFAS's river discharge forecast haven't been computed yet, so a flood assessment's confidence is never allowed to be anything but low, and its reasoning must say so explicitly. The ICPAC drought indicator and NDVI are never used for flood.",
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
        "Grounding, not freestyling: Stages 2 and 4 cannot output an unsupported claim. Anything not traceable to a vetted rule or confirmed data is rejected automatically, before a human ever sees it. From 27 December 2026, code also checks that a cited rule applies: the hazard matches, the level is high enough and, where the rule asks for it, the drought has lasted long enough. Some rules also need something Degdeg has no data on, such as displacement or livestock in poor condition. Those are shown as “assumed”, never as confirmed. Before that date, health risks were not checked this way. Some cited rules whose trigger level had not been reached, for example a rule for drought at “Warning” cited when the level was “Watch” (yellow). 3,738 of 4,434 rule citations from 1–27 December would have failed this check. Those records are kept and have not been changed.",
        "Structured validation: Every AI response is checked against a strict technical schema. Malformed or non-compliant output is retried once; if it still fails, it's routed to a review queue that admins can browse in the admin panel, rather than silently discarded or force-accepted.",
        "Human review of every warning: A low or watch assessment publishes automatically. Every warning or emergency assessment is held back from public display, however confident the AI is, until an administrator or health officer confirms it (publishes it) or rejects it (keeps it hidden) in the admin panel. Either decision, and who made it, is permanently recorded. While an assessment is held, the public map shows the last published level for that district with its date and the label “Update awaiting review”. This rule started on 27 December 2026. Before that date, only warnings and emergencies where the AI had low confidence were held, and the rest were published without review. Every advisory stays a draft until a human approves it.",
        "Full audit logging: Every AI call — the prompt it was given, the exact response, and the validation outcome — is written to an immutable log. That log is, in effect, the methodology annex: it's how a reviewer can verify the claims on this page against what the system actually did. This isn't just a design principle — the log itself is browsable in the admin panel (Admin role only, since prompts can contain internal detail), filterable by stage, woreda, and validation outcome.",
      ],
    },
    {
      heading: "Human Oversight",
      body: [
        "The system defines four roles: Admin (full access), Health Officer (can approve advisories for their assigned region), Disaster Risk Management (DRM) Officer, and Viewer (read-only).",
        "Every hazard assessment at warning or emergency level is withheld from public display until an admin or health officer confirms or rejects it, whatever the AI's confidence. Low and watch assessments publish automatically. AI-drafted advisories stay in draft status until a Health Officer (for their own region) or Admin (any region) approves them — both the approval timestamp and the approver are recorded.",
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
      heading: "Weekly Climate-Health Outlook",
      body: [
        "Every week, Degdeg produces a regional bulletin summarizing the whole hazard picture, the highest-risk woredas, changes since the previous week, anticipated health risks (each citing a vetted rule), recommended preparedness actions, and an explicit statement of uncertainty and data vintage per source. Like advisories, it's written in both Somali and English and stays a draft until a health officer approves it.",
        "The 'changes since last week' section is computed from stored history (hazard_states, which is append-only) — comparing today's confirmed level for each woreda against whatever was the latest confirmed level at the start of the reporting period. It is never asked of the model to recall.",
        "An honest comparison depends on the two ends of that comparison being grounded in the same evidence. If a methodology or data-source change (e.g. a new Earth-observation source going live, or ICPAC's CDI migrating from single-point to zonal-mean sampling) falls inside a given week's comparison window, the system detects this automatically (a dated registry, lib/ai/grounding-method-changes.ts) and the bulletin is required to state plainly that part of the apparent change may reflect newly available evidence rather than real conditions — rather than presenting a methodology artifact as a clean weather-driven trend.",
      ],
    },
    {
      id: "data-sources",
      heading: "Data Sources",
      body: [
        "Every Earth-observation source (CHIRPS, ICPAC, NDVI, GloFAS) runs as a scheduled job (Python + GitHub Actions, not Vercel — raster download and true polygon zonal statistics don't fit Vercel's function time limit), and every run is logged, successful or not, so staleness is always visible rather than silently assumed. Every source computes a true zonal mean over each woreda's full boundary polygon, never a single center-point sample.",
        "Manually-entered data: other bulletins from ICPAC, FEWS NET, and regional disaster-management offices, distinct from the automated sources above, are occasionally entered by hand through the admin panel.",
        "Protocol documents: WHO guidelines, Sphere standards, and national health protocols are ingested as PDFs, chunked, and indexed so the AI advisor can retrieve and cite them.",
        "Plausibility checks: GloFAS is currently the only source with an explicit plausibility check — every reading is compared against that reach's own long-term average discharge, and an implausible value (too low or too high to be a real river reading) is flagged, stored for audit, and excluded from what reaches the AI's grounding — treated identically to no reading at all, never silently passed through. The other sources don't yet have an equivalent bespoke check; their confidence is ordinary read-the-data confidence, not a claim that every value has been sanity-checked.",
        "Important: ICPAC's drought indicator, CHIRPS, and NDVI feed the drought assessment only, additive to (never replacing) Open-Meteo. GloFAS feeds the flood assessment only, for riverine woredas only; return-period thresholds haven't been computed yet, so flood confidence never rises above low.",
        "Dry-season rainfall: where less than 3 mm of rain is normal for 5 days, a very small difference can look like a large percentage. There, Degdeg ignores the percentage of normal and shows only the millimetres. Where 3–5 mm is normal, the percentage is marked unreliable and is never the only reason for a drought level. These cut-offs are Degdeg's own, set from its own data; we found no published standard to follow. They apply to drought assessments from 28 December 2026.",
        "Rainy-season total: where the 5-day percentage can't be relied on, Degdeg also looks at the total rain of the woreda's last main rainy season (March–May, July–September or October–December) compared with the 1991–2020 normal. A season counts as a main one if it normally brings at least 15% of the year's rain. If it brought less than 75% of normal, that can support Watch on its own, but it can never support Warning or higher. If any reading is missing, no total is given. The choice of season and both cut-offs (15% and 75%) are Degdeg's own, set from its own data, not a published standard. They apply from 28 December 2026.",
      ],
    },
    {
      heading: "Current Limitations & Roadmap",
      body: [
        "In the interest of being straightforward: soil moisture and land surface temperature are identified candidate sources but not yet integrated into the data used.",
        "GloFAS return-period thresholds (2/5/20-year) haven't been computed yet — the historical reanalysis download they'd be fitted from is deliberately paused (not abandoned), and is scoped as a future-phase, better-resourced workstream, not a blocker to the current seed study.",
        "Observed flood extent (e.g. Copernicus Global Flood Monitoring) hasn't been ingested — it was evaluated and deliberately deferred, since it belongs more naturally with future forecast-verification work than the current early-warning pipeline.",
        "Vulnerability/exposure weighting hasn't been built — anticipated risk is currently hazard-driven only.",
        "Authentication was only recently wired up. Role assignment (who becomes a Health Officer or Admin, and for which region) is currently done directly against the database rather than through a self-service admin UI — that's the next piece of access-control work.",
        "Forecast history (past hazard-level assessments) is preserved and never overwritten. A store for what actually happened on the ground — case counts, admissions, deaths, or a confirmed outbreak/IPC threshold — now exists too, so a forecast can eventually be checked against reality. That store is empty today, and that's expected, not a problem: no outcome data is ever backfilled or invented, only entered from a named real source. We will not publish an accuracy percentage or any other performance metric until enough real outcome data has accumulated to calculate one honestly.",
      ],
    },
  ],
  dataSourcesTable: [
    {
      name: "Open-Meteo",
      resolution: "Point",
      cadence: "Daily",
      latency: "Real-time",
      licence: "Open, free",
      method: "Direct API call",
    },
    {
      name: "ICPAC Combined Drought Indicator",
      resolution: "~1.1km",
      cadence: "10 days",
      latency: "3–13 weeks",
      licence: "CC BY 4.0",
      method: "Polygon zonal mean",
    },
    {
      name: "CHIRPS",
      resolution: "~5.5km",
      cadence: "5 days (pentad)",
      latency: "~2 days",
      licence: "Open, free",
      method: "Polygon zonal mean",
    },
    {
      name: "NDVI (FEWS NET eVIIRS)",
      resolution: "375m",
      cadence: "10 days",
      latency: "~1 day initially, revised over up to 30 days",
      licence: "Public domain",
      method: "Polygon zonal mean",
    },
    {
      name: "GloFAS",
      resolution: "~5.5km",
      cadence: "Daily",
      latency: "Real-time (+24h forecast)",
      licence: "Open, free (registration required)",
      method: "5×5-cell neighborhood max",
    },
    {
      name: "HydroRIVERS",
      resolution: "Geographic",
      cadence: "Static (doesn't change)",
      latency: "N/A",
      licence: "Open, attribution required",
      method: "One-time spatial join",
    },
  ],
  dataSourcesTableHeaders: {
    source: "Source",
    resolution: "Resolution",
    cadence: "Cadence",
    latency: "Real Latency",
    licence: "Licence",
    method: "Method",
  },
  frameworksCtaLabel: "See the international frameworks that guide Degdeg",
};

/**
 * Kiswahili: English throughout, deliberately. The methodology page is a
 * long technical annex written for due-diligence readers; it was not in the
 * Kiswahili scope, and an unreviewed machine draft of it would be a
 * liability rather than an aid. MethodologyPage shows an explicit
 * English-content notice when the interface language is Kiswahili, so the
 * reader is told rather than left to wonder.
 */
const sw: MethodologyContent = en;

export const methodologyContent: Record<Language, MethodologyContent> = { so, en, sw };

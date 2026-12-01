'use strict';

const state = {
  data: null,
  selectedStateId: null,
  igIdeologyOverrides: {},
  partyIdeologyOverrides: {},
  cloutScope: 'controlled',
  activeLaws: {},
  isLawAdmin: false,
  inspectedLawCatId: null,
  selectedAlignmentPartyId: null,
  displayedNews: [],
  selectedRadicalStatus: null,
};

// 1. Track active language in state (defaults to saved choice or 'en')
state.lang = localStorage.getItem('siteLang') || 'en';

// 3. Wire up the EN / RU / UZ buttons and re-render active views
function initLanguageSwitch() {
  const buttons = document.querySelectorAll('.lang-btn[data-lang]');
  if (!buttons.length) return;

  const syncButtons = () => {
    buttons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.lang === state.lang);
    });
    document.documentElement.lang = state.lang;
    applyLanguageUpdates();
    renderRadicalsChart()
  };

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLang = btn.dataset.lang;
      if (!nextLang || nextLang === state.lang) return;
      state.lang = nextLang;
      localStorage.setItem('siteLang', nextLang);
      syncButtons();
    });
  });

  syncButtons();
}

state.theme = localStorage.getItem('siteTheme') || 'light';

function applyTheme(theme) {
  state.theme = theme === 'dark' ? 'dark' : 'light';
  const isDark = state.theme === 'dark';

  if (isDark) {
    document.documentElement.dataset.theme = 'dark';
  } else {
    delete document.documentElement.dataset.theme;
  }

  localStorage.setItem('siteTheme', state.theme);

  const btn = $('themeToggle');
  const icon = $('themeToggleIcon');
  const label = $('themeToggleLabel');
  if (btn) btn.setAttribute('aria-pressed', String(isDark));
  if (icon) icon.textContent = isDark ? '☀' : '☾';
  if (label) label.textContent = isDark ? 'Light' : 'Dark';

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isDark ? '#1A130F' : '#F8F7F4');
}

function initThemeSwitch() {
  applyTheme(state.theme);
  const btn = $('themeToggle');
  if (!btn) return;

  btn.addEventListener('click', () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    if (state.data) {
      initMap();
      renderPopulationAlignmentCharts();
    }
  });
}

function applyStaticTranslations() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    const text = t(key);
    if (text) el.textContent = text;
  });
}

function applyLanguageUpdates() {
  applyStaticTranslations();
  renderSiteMeta();
  initMap();
  renderLegend();

  renderStateChips();
  if (state.selectedStateId && state.data?.states?.[state.selectedStateId]) {
    renderStateDetails(state.data.states[state.selectedStateId]);
  }
  renderParliament();
  renderParties();
  renderInterestGroups();
  renderLawsPage();
  if (state.inspectedLawCatId) {
    openLawCategoryModal(state.inspectedLawCatId);
  }
  renderPopulationAlignmentCharts();
  renderNews(false, false);
  renderComments();

}

const UI_STRINGS = {
  en: {
    mostControversialLaw: 'Most Controversial Law',
radicalsCaused: '+{pct}% Radicals',
noControversialLaws: 'No enacted laws are currently generating radicals.',
    radicalsEyebrow: 'Political Stability',
radicalsHeading: 'Radicals & Loyalists',
radicalsLabel: 'Radicals',
loyalistsLabel: 'Loyalists',
neutralActiveLabel: 'Neutral (Ideological)',
igRadicalsEyebrow: 'Law Alignment by Stratum',
igRadicalsHeading: 'Interest Group Radicalism & Loyalty',
igRadicalsFilterHeading: '{status} — Interest Group Share',
igRadicalsHint: 'Apolitical pops remain neutral. Ideological groups radicalize when active laws oppose their beliefs.',
radicalizedByLaws: 'Opposes active: {laws}',
pleasedByLaws: 'Endorses active: {laws}',
noIdeologyNeutral: 'No active law friction',
    allIdeologiesHeading: 'All Possible Ideologies',
    lawGroupTag: 'Law Category',
    otherOptionsHeading: 'Alternative Options',
    viewOptionsHint: 'View {count} options',
    alternativeOptionBadge: 'Alternative',
    readOnlyLawNotice: 'Laws are set by the government and cannot be changed by visitors.',
    navLaws: 'Laws',
    lawsEyebrow: 'Governance & Institutions',
    lawsHeading: 'Active Laws & Reforms',
    lawsSubtitle: 'Inspect enacted laws, compare alternative reforms, and review prerequisites and interest group reactions.',
    resetLawsBtn: 'Reset to Default Laws',
    currentlyEnacted: 'Currently Enacted',
    availableReforms: 'Available Reforms & Alternatives',
    enactLawBtn: 'Enact Law',
    enactedBadge: 'Active',
    noPrerequisites: 'No special prerequisites',
    igEndorseLabel: 'Endorsed by',
    igOpposeLabel: 'Opposed by',
    popularStancesEyebrow: 'Grassroots Attitudes',
    popularStancesHeading: 'Popular Stances',
    popularStancesSubtitle: 'Prevailing public and factional attitudes that cannot be enacted manually by decree.',
    cannotEnactManually: 'Group Attitude · Cannot be enacted manually',
    socialComposition: 'Social Composition',
    voterBase: 'Voter Base',
    popularStancePrefix: 'Popular stance on {category}',
    adoptedByParties: 'Adopted by Parties',
    popAlignmentEyebrow: 'Demographics & Alignment',
    popAlignmentHeading: 'Population Party Alignment',
    apoliticalLabel: 'Apolitical',
    igAlignmentEyebrow: 'Social Strata Breakdown',
    igAlignmentHeading: 'Interest Groups by Party & Apolitical Share',
    igAlignmentFilterHeading: '{party} — Interest Group Share',
    igAlignmentHint: 'Click or hover a slice on the party pie chart to see which interest groups are apolitical or back that party.',
    showAllGroups: 'Show all',
    scopeControlled: 'Controlled',
    scopeGlobal: 'Global',
    overallCloutLabelControlled: 'Controlled Territories Clout',
    overallCloutLabelGlobal: 'Global Turkestan Clout',
    regionsCounted: '{count} regions',
    navPopulation: 'Population',
    interestGroupsEyebrow: 'Population & Social Strata',
    interestGroupsHeading: 'Population & Interest Groups',
    interestGroupsSubtitle: 'Distribution of political clout across Turkestan and the ideologies defining each social stratum.',
    avgClout: '{pct}% Clout',
    partyAllegiance: 'Party Allegiance',
    politicalInfluence: 'Political Influence',
    clickForMoreInfo: 'Click for more info',
    ideologyTag: 'Ideology',
    ideologiesLabel: 'Ideologies',
    stanceOn: 'Stance on {category}',
    stronglyEndorse: 'Strongly Endorse',
    endorse: 'Endorse',
    neutralTowards: 'Neutral towards',
    oppose: 'Oppose',
    stronglyOppose: 'Strongly Oppose',
    heldByGroups: 'Held by Interest Groups',
    navParliament: 'Parliament',
    parliamentEyebrow: 'Legislature',
    parliamentHeading: 'Parliament composition',
    parliamentSubtitle: 'Each region awards its voting power to its leading party.',
    totalSeats: '{count} total seats',
    majorityNeeded: '{count} for majority',
    seatsShare: '{seats} seats ({pct}%)',
    regionsWonCount: '{count} regions',
    partiesEyebrow: 'The contenders',
    partiesHeading: 'Political parties',
    partiesSubtitle: 'Who they are, who leads them and where they are strongest.',
    representedHeading: 'Represented in parliament',
    unrepresentedHeading: 'Unrepresented',
    representedPartiesHeading: 'Represented in Parliament',
    unrepresentedPartiesHeading: 'Unrepresented',
    datelineEdition: 'Politics · Elections · Analysis',
    navMap: 'Map',
    navParties: 'Parties',
    navNews: 'News',
    navComments: 'Comments',
    mapEyebrow: 'Interactive Map',
    mapHeading: 'Who leads where',
    mapSubtitle: 'Each region is colored by the party with the highest vote share. Hover for a quick look, then select a region for the full breakdown.',
    stateProfileEyebrow: 'State profile',
    selectStateTitle: 'Select a state',
    selectStateBody: 'Tap or click a region on the map, or pick one above, to see its capital, population, party results and key facts.',
    capital: 'Capital',
    population: 'Population',
    voteShare: 'Vote Share',
    partyPopularity: 'Party Popularity',
    keyFacts: 'Key Facts',
    clickForDetails: 'Click for details',
    clickForProfile: 'Click to view profile',
    ofStates: '{count} of {total} states',
    nonVotingTerritory: 'Non-voting territory',
    occupiedByWhites: 'Occupied by Whites',
    occupiedByReds: 'Occupied by Reds',
    occupiedByAlash: 'Occupied by Alash',
    nonVotingReasonPrefix: 'State is not voting due to:',
    noReasonSpecified: 'No reason specified.',
    leadsBy: '{party} leads by {margin} pts',
    leadsWith: '{party} leads with {pct}%',
    leader: 'Leader',
    ideology: 'Ideology',
    strongholds: 'Strongholds',
    leadsIn: 'Leads in',
    noStatePlurality: 'No state plurality',
    newsEyebrow: "Today's reading",
    newsHeading: 'Top stories',
    newsSubtitle: 'Four stories picked at random from the newsroom archive.',
    shuffleNews: 'Shuffle News',
    readDispatch: 'Read dispatch →',
    dispatch: 'Dispatch',
    newsLoadedStatus: 'Loaded four new stories.',
    liveFeed: 'Live feed preview',
    commentsHeading: 'Reader voices',
    recentMessages: '{count} recent messages from Telegram',
    readerFallback: 'Reader',
    joinTelegram: 'Join & Comment on Telegram',
    commentsFoot: 'Read-only on this site. Replies are posted in our Telegram channel.',
    footerNote: 'All parties, regions, results and stories on this site are fictional sample data.',
    followTelegram: 'Follow on Telegram',
    discussTelegram: 'Discuss on Telegram',
    close: 'Close'
  },
  ru: {
    mostControversialLaw: 'Самый спорный закон',
radicalsCaused: '+{pct}% радикалов',
noControversialLaws: 'Действующие законы сейчас не вызывают радикализации.',
    radicalsEyebrow: 'Политическая стабильность',
radicalsHeading: 'Радикалы и лоялисты',
radicalsLabel: 'Радикалы',
loyalistsLabel: 'Лоялисты',
neutralActiveLabel: 'Нейтральные (идейные)',
igRadicalsEyebrow: 'Отношение слоёв к законам',
igRadicalsHeading: 'Радикализм и лояльность групп интересов',
igRadicalsFilterHeading: '{status} — доля по группам интересов',
igRadicalsHint: 'Аполитичное население остаётся нейтральным. Идейные группы радикализируются, если действующие законы противоречат их взглядам.',
radicalizedByLaws: 'Против законов: {laws}',
pleasedByLaws: 'Поддерживают: {laws}',
noIdeologyNeutral: 'Нет острых противоречий с законами',
    allIdeologiesHeading: 'Все возможные идеологии',
    lawGroupTag: 'Категория законов',
    otherOptionsHeading: 'Альтернативные варианты',
    viewOptionsHint: 'Вариантов: {count}',
    alternativeOptionBadge: 'Альтернатива',
    readOnlyLawNotice: 'Законы устанавливаются правительством и недоступны для изменения посетителям.',
    navLaws: 'Законы',
    lawsEyebrow: 'Управление и институты',
    lawsHeading: 'Действующие законы и реформы',
    lawsSubtitle: 'Текущее законодательство, доступные альтернативы, условия принятия и реакция групп интересов.',
    resetLawsBtn: 'Сбросить к исходным законам',
    currentlyEnacted: 'Действующий закон',
    availableReforms: 'Доступные реформы и альтернативы',
    enactLawBtn: 'Принять закон',
    enactedBadge: 'Действует',
    noPrerequisites: 'Особых условий нет',
    igEndorseLabel: 'Поддерживают',
    igOpposeLabel: 'Против',
    popularStancesEyebrow: 'Общественные настроения',
    popularStancesHeading: 'Общественные позиции',
    popularStancesSubtitle: 'Позиции групп и населения, которые невозможно ввести или отменить указом.',
    cannotEnactManually: 'Позиция групп · Не принимается указом',
    socialComposition: 'Социальный состав',
    voterBase: 'Электоральная база',
    popularStancePrefix: 'Народная позиция по вопросу: {category}',
    adoptedByParties: 'Разделяют партии',
    popAlignmentEyebrow: 'Демография и симпатии',
    popAlignmentHeading: 'Партийные симпатии населения',
    apoliticalLabel: 'Аполитичные',
    igAlignmentEyebrow: 'Разрез по социальным слоям',
    igAlignmentHeading: 'Группы интересов: партии и аполитичность',
    igAlignmentFilterHeading: '{party} — доля по группам интересов',
    igAlignmentHint: 'Наведите или нажмите на сектор диаграммы, чтобы увидеть, какие группы аполитичны или поддерживают партию.',
    showAllGroups: 'Все группы',
    scopeControlled: 'Под контролем',
    scopeGlobal: 'Весь Туркестан',
    overallCloutLabelControlled: 'Влияние в подконтрольных уездах',
    overallCloutLabelGlobal: 'Общее влияние по всему Туркестану',
    regionsCounted: '{count} уездов',
    navPopulation: 'Население',
    interestGroupsEyebrow: 'Население и социальные слои',
    interestGroupsHeading: 'Население и группы интересов',
    interestGroupsSubtitle: 'Распределение политического влияния в Туркестане и идеологии каждого социального слоя.',
    avgClout: '{pct}% влияния',
    partyAllegiance: 'Партийные симпатии',
    politicalInfluence: 'Политическое влияние',
    clickForMoreInfo: 'Нажмите для подробностей',
    ideologyTag: 'Идеология',
    ideologiesLabel: 'Идеологии',
    stanceOn: 'Позиция по вопросу: {category}',
    stronglyEndorse: 'Решительно поддерживают',
    endorse: 'Поддерживают',
    neutralTowards: 'Нейтральны к',
    oppose: 'Выступают против',
    stronglyOppose: 'Решительно против',
    heldByGroups: 'Разделяют группы интересов',
    navParliament: 'Парламент',
    parliamentEyebrow: 'Законодательный орган',
    parliamentHeading: 'Состав парламента',
    parliamentSubtitle: 'Каждый регион передаёт свои мандаты победившей партии.',
    totalSeats: 'Всего мандатов: {count}',
    majorityNeeded: 'Для большинства: {count}',
    seatsShare: '{seats} манд. ({pct}%)',
    regionsWonCount: 'Регионов: {count}',
    partiesEyebrow: 'Участники',
    partiesHeading: 'Политические партии',
    partiesSubtitle: 'Кто они, кто их возглавляет и где они наиболее сильны.',
    representedHeading: 'Представлены в парламенте',
    unrepresentedHeading: 'Не представлены в парламенте',
    representedPartiesHeading: 'Представлены в парламенте',
    unrepresentedPartiesHeading: 'Не представлены в парламенте',
    datelineEdition: 'Политика · Выборы · Аналитика',
    navMap: 'Карта',
    navParties: 'Партии',
    navNews: 'Новости',
    navComments: 'Комментарии',
    mapEyebrow: 'Интерактивная карта',
    mapHeading: 'Кто лидирует в регионах',
    mapSubtitle: 'Каждый регион окрашен в цвет партии с наибольшей долей голосов. Наведите курсор для просмотра или выберите регион.',
    stateProfileEyebrow: 'Профиль региона',
    selectStateTitle: 'Выберите регион',
    selectStateBody: 'Нажмите на регион на карте или выберите его из списка ниже, чтобы увидеть столицу, население, результаты партий и ключевые факты.',
    capital: 'Столица',
    population: 'Население',
    voteShare: 'Доля голосов',
    partyPopularity: 'Популярность партий',
    keyFacts: 'Ключевые факты',
    clickForDetails: 'Нажмите для подробностей',
    clickForProfile: 'Нажмите, чтобы открыть профиль',
    ofStates: '{count} из {total} регионов',
    nonVotingTerritory: 'Неголосующая территория',
    occupiedByWhites: 'Оккупировано белыми',
    occupiedByReds: 'Оккупировано красными',
    occupiedByAlash: 'Оккупировано «Алаш»',
    nonVotingReasonPrefix: 'Регион не голосует по причине:',
    noReasonSpecified: 'Причина не указана.',
    leadsBy: '{party} лидирует с отрывом {margin} п.п.',
    leadsWith: '{party} лидирует с {pct}%',
    leader: 'Лидер',
    ideology: 'Идеология',
    strongholds: 'Оплоты',
    leadsIn: 'Лидирует в:',
    noStatePlurality: 'Нет большинства ни в одном регионе',
    newsEyebrow: 'Чтение на сегодня',
    newsHeading: 'Главные новости',
    newsSubtitle: 'Четыре случайные статьи из архива редакции.',
    shuffleNews: 'Обновить новости',
    readDispatch: 'Читать материал →',
    dispatch: 'Сводка',
    newsLoadedStatus: 'Загружены четыре новые статьи.',
    liveFeed: 'Прямой эфир',
    commentsHeading: 'Голоса читателей',
    recentMessages: '{count} последних сообщений из Telegram',
    readerFallback: 'Читатель',
    joinTelegram: 'Присоединиться и обсудить в Telegram',
    commentsFoot: 'Только для чтения на сайте. Комментарии публикуются в нашем Telegram-канале.',
    footerNote: 'Все партии, регионы, результаты и новости на этом сайте основаны на исторической реконструкции.',
    followTelegram: 'Подписаться в Telegram',
    discussTelegram: 'Обсудить в Telegram',
    close: 'Закрыть'
  },
  uz: {
    mostControversialLaw: 'Eng bahsli qonun',
radicalsCaused: '+{pct}% radikal',
noControversialLaws: 'Amaldagi qonunlar hozircha radikallashuv keltirib chiqarmayapti.',
    radicalsEyebrow: 'Siyosiy barqarorlik',
radicalsHeading: 'Radikallar va loyallar',
radicalsLabel: 'Radikallar',
loyalistsLabel: 'Loyallar',
neutralActiveLabel: 'Betaraf (ğoyaviy)',
igRadicalsEyebrow: 'Qatlamlarning qonunlarga munosabati',
igRadicalsHeading: 'İjtimoiy qatlamlar radikalligi va sadoqati',
igRadicalsFilterHeading: '{status} — qatlamlar uluşi',
igRadicalsHint: 'Siyosatdan yiroq aholi betaraf qoladi. Ğoyaviy qatlamlar amaldagi qonunlar ularning qarashlariga zid bölsa, radikallaşadi.',
radicalizedByLaws: 'Amaldagi qonunlarga qarşi: {laws}',
pleasedByLaws: 'Qöllab-quvvatlaydi: {laws}',
noIdeologyNeutral: 'Qonunlar bilan keskin ziddiyat yöq',
    allIdeologiesHeading: 'Barcha mumkin bölgan ğoyalar',
    lawGroupTag: 'Qonun toifasi',
    otherOptionsHeading: 'Muqobil variantlar',
    viewOptionsHint: '{count} ta variant',
    alternativeOptionBadge: 'Muqobil',
    readOnlyLawNotice: 'Qonunlar hukumat tomonidan belgilanadi va tashrif buyuruvchilar ularni o‘zgartira olmaydi.',
    navLaws: 'Qonunlar',
    lawsEyebrow: 'Boşqaruv va muassasalar',
    lawsHeading: 'Amaldagi qonunlar va islohotlar',
    lawsSubtitle: 'Joriy qonunlar, ularni almaştiriş imkoniyatlari, şartlari va ijtimoiy qatlamlar munosabati.',
    resetLawsBtn: 'Dastlabki qonunlarga qaytiş',
    currentlyEnacted: 'Amaldagi qonun',
    availableReforms: 'Almashtirish mumkin bölgan qonunlar',
    enactLawBtn: 'Qonunni qabul qiliş',
    enactedBadge: 'Amalda',
    noPrerequisites: 'Maxsus şartlar yöq',
    igEndorseLabel: 'Qöllab-quvvatlaydi',
    igOpposeLabel: 'Qarşi',
    popularStancesEyebrow: 'Ommaviy kayfiyat',
    popularStancesHeading: 'Ommaviy munosabatlar',
    popularStancesSubtitle: 'Farmon bilan qabul qilib bölmaydigan ijtimoiy va partiyaviy munosabatlar.',
    cannotEnactManually: 'Qatlam munosabati · Qonun sifatida qabul qilinmaydi',
    socialComposition: 'İjtimoiy tarkib',
    voterBase: 'Saylovçilar bazasi',
    popularStancePrefix: '{category} böyiça ommabop qarash',
    adoptedByParties: 'Uşbu ğoyani qabul qilgan partiyalar',
    popAlignmentEyebrow: 'Demografiya va moyillik',
    popAlignmentHeading: 'Aholining partiyalarga moyilligi',
    apoliticalLabel: 'Siyosatdan yiroq',
    igAlignmentEyebrow: 'İjtimoiy qatlamlar kesimi',
    igAlignmentHeading: 'İjtimoiy qatlamlar: partiyalar va betaraflik',
    igAlignmentFilterHeading: '{party} — qatlamlar uluşi',
    igAlignmentHint: 'Qaysi ijtimoiy qatlamlar siyosatdan yiroqligini yoki partiyani qöllab-quvvatlaşini köriş uçun doiraviy diagrammani bosing.',
    showAllGroups: 'Barçasini köriş',
    scopeControlled: 'Nazoratdagi',
    scopeGlobal: 'Umumiy',
    overallCloutLabelControlled: 'Nazoratdagi uyezdlarda siyosiy ta’sir',
    overallCloutLabelGlobal: 'Butun Turkiston böylab siyosiy ta’sir',
    regionsCounted: '{count} ta uyezd',
    navPopulation: 'Aholi',
    interestGroupsEyebrow: 'Aholi va ijtimoiy qatlamlar',
    interestGroupsHeading: 'Aholi va ijtimoiy qatlamlar',
    interestGroupsSubtitle: 'Turkiston böylab siyosiy ta’sir taqsimoti va har bir ijtimoiy qatlamni belgilovçi ğoyalar.',
    avgClout: '{pct}% ta’sir',
    partyAllegiance: 'Partiyalarga moyillik',
    politicalInfluence: 'Siyosiy ta’sir',
    clickForMoreInfo: 'Batafsil ma’lumot uçun bosing',
    ideologyTag: 'Ğoya',
    ideologiesLabel: 'Ğoyalar',
    stanceOn: '{category} böyiça munosabat',
    stronglyEndorse: 'Qat’iy qöllab-quvvatlaydi',
    endorse: 'Qöllab-quvvatlaydi',
    neutralTowards: 'Betaraf',
    oppose: 'Qarşi',
    stronglyOppose: 'Qat’iy qarşi',
    heldByGroups: 'Uşbu ğoyaga ega qatlamlar',
    navParliament: 'Qurultoy',
    parliamentEyebrow: 'El kengaşi',
    parliamentHeading: 'Qurultoy tarkibi',
    parliamentSubtitle: 'Har bir ölka öz ovoz kuçini eng köp ovoz olgan partiyaga beradi.',
    totalSeats: 'Jami örinlar: {count}',
    majorityNeeded: 'Köpçilik uçun: {count}',
    seatsShare: '{seats} örin ({pct}%)',
    regionsWonCount: '{count} ölka',
    partiesEyebrow: 'Kuraşuvçilar',
    partiesHeading: 'Siyosiy partiyalar',
    partiesSubtitle: 'Ular kimlar, yetakçilari kim va qayerda eng kuçli.',
    representedHeading: 'Qurultoyda örni borlar',
    unrepresentedHeading: 'Qurultoyga kirmaganlar',
    representedPartiesHeading: 'Qurultoyda örni borlar',
    unrepresentedPartiesHeading: 'Qurultoyga kirmaganlar',
    datelineEdition: 'Siyosat · Saylovlar · Tahlil',
    navMap: 'Xarita',
    navParties: 'Partiyalar',
    navNews: 'Xabarlar',
    navComments: 'Fikrlar',
    mapEyebrow: 'Jonli xarita',
    mapHeading: 'Qayerda kim yetakçi',
    mapSubtitle: 'Har bir ölka eng köp ovoz olgan partiya rangiga böyalgan. Qisqa köriş uçun ustiga olib boring, töliq ma’lumot uçun ölkani tanlang.',
    stateProfileEyebrow: 'Ölka körsatkiçi',
    selectStateTitle: 'Ölkani tanlang',
    selectStateBody: 'Boşkent, aholi soni, partiyalar natijasi va asosiy ma’lumotlarni köriş uçun xaritadagi ölkani bosing yoki yuqoridan tanlang.',
    capital: 'Boşkent',
    population: 'Aholi soni',
    voteShare: 'Ovoz uluşi',
    partyPopularity: 'Partiyalar nufuzi',
    keyFacts: 'Asosiy ma’lumotlar',
    clickForDetails: 'Tafsilotlar uçun bosing',
    clickForProfile: 'Körsatkiçni oçiş uçun bosing',
    ofStates: '{total} ölkadan {count} tasi',
    nonVotingTerritory: 'Ovoz bermaydigan yer',
    occupiedByWhites: 'Oqlar egallagan yer',
    occupiedByReds: 'Qizillar egallagan yer',
    occupiedByAlash: '«Alaş» egallagan yer',
    nonVotingReasonPrefix: 'Ölka quyidagi sababga köra ovoz bermayapti:',
    noReasonSpecified: 'Sababi körsatilmagan.',
    leadsBy: '{party} {margin} foiz band farq bilan oldinda',
    leadsWith: '{party} {pct}% ovoz bilan yetakçi',
    leader: 'Yetakçi',
    ideology: 'Ğoya',
    strongholds: 'Tayanç ölkalar',
    leadsIn: 'Yetakçi ölkalari:',
    noStatePlurality: 'Heç bir ölkada ustunlik yöq',
    newsEyebrow: 'Bugungi öqiş',
    newsHeading: 'Asosiy xabarlar',
    newsSubtitle: 'Tahririyat xazinasidan tasodifiy tanlangan tört yozuv.',
    shuffleNews: 'Xabarlarni yangilaş',
    readDispatch: 'Yozuvni öqiş →',
    dispatch: 'Bildiriş',
    newsLoadedStatus: 'Törtta yangi xabar yuklandi.',
    liveFeed: 'Jonli oqim',
    commentsHeading: 'Öquvçilar ovozi',
    recentMessages: 'Telegram’dagi sönggi {count} ta yozişma',
    readerFallback: 'Öquvçi',
    joinTelegram: 'Telegram’ga qöşiling va fikr bildiring',
    commentsFoot: 'Saytda faqat öqiş mumkin. Fikrlar Telegram kanalimizda yoziladi.',
    footerNote: 'Uşbu saytdagi barça partiyalar, ölkalar, natijalar va xabarlar tarixiy qayta tiklaş asosida tuzilgan.',
    followTelegram: 'Telegram’da kuzatiş',
    discussTelegram: 'Telegram’da muhokama qiliş',
    close: 'Yopiş'
  }
};

// 1. UI string helper
function t(key, vars = {}) {
  let str = UI_STRINGS[state.lang]?.[key] || UI_STRINGS.en[key] || key;
  for (const [k, v] of Object.entries(vars)) {
    str = str.replace(`{${k}}`, v);
  }
  return str;
}

// 2. Localized data field helper (reads `fieldRu` when currentLang === 'ru', etc.)
function pick(obj, field) {
  if (!obj) return '';
  if (state.lang === 'ru' && obj[`${field}Ru`] !== undefined && obj[`${field}Ru`] !== '') {
    return obj[`${field}Ru`];
  }
  if (state.lang === 'uz' && obj[`${field}Uz`] !== undefined && obj[`${field}Uz`] !== '') {
    return obj[`${field}Uz`];
  }
  return obj[field] ?? '';
}

const $ = (id) => document.getElementById(id);

function isNonVotingRegion(region) {
  return Boolean(region && (region.nonVoting === true || region.status === 'non-voting'));
}

function isCountedRegion(id, region) {
  if (!region || isNonVotingRegion(region)) return false;
  if (id === 'Aral' || id === 'Aral_Sea' || id === 'AralSea' || region.name === 'Aral Sea') {
    return false;
  }
  return Boolean(region.results && Object.keys(region.results).length > 0);
}


function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNumber(n) {
  const localeMap = { en: 'en-US', ru: 'ru-RU', uz: 'uz-Latn-UZ' };
  return Number(n).toLocaleString(localeMap[state.lang] || 'en-US');
}

function getParty(partyId, stateObj = null) {
  if (stateObj?.customParties) {
    const custom = stateObj.customParties.find((p) => p.id === partyId);
    if (custom) return custom;
  }
  if (!state.data?.parties) return null;
  return state.data.parties.find((p) => p.id === partyId) || null;
}

function getSortedResults(stateObj) {
  if (!stateObj?.results) return [];
  return Object.entries(stateObj.results)
    .map(([partyId, pct]) => ({
      partyId,
      pct: Number(pct),
      party: getParty(partyId, stateObj)
    }))
    .sort((a, b) => b.pct - a.pct);
}

// Handles SVG ID "Jarkent" -> data.json key "Dzharkent"
function resolveStateId(svgId) {
  if (!state.data?.states) return null;
  if (state.data.states[svgId]) return svgId;
  if (svgId === 'Jarkent' && state.data.states.Dzharkent) return 'Dzharkent';
  return null;
}

function getPathForStateId(stateId) {
  return (
    document.getElementById(stateId) ||
    (stateId === 'Dzharkent' ? document.getElementById('Jarkent') : null)
  );
}


function getGroupAlignmentMap(group) {
  const allParties = state.data?.parties || [];
  const activeParties = allParties.filter((p) => !isUnvotableParty(p));

  // 1. Use explicit group.alignment if provided
  if (group?.alignment && typeof group.alignment === 'object') {
    const raw = { apolitical: Number(group.alignment.apolitical) || 0 };
    activeParties.forEach((p) => {
      raw[p.id] = Number(group.alignment[p.id]) || 0;
    });
    const sum = Object.values(raw).reduce((acc, n) => acc + n, 0);
    if (sum > 0) {
      const normalized = {};
      Object.entries(raw).forEach(([k, v]) => {
        normalized[k] = Number(((v / sum) * 100).toFixed(1));
      });
      return normalized;
    }
  }

  // 2. Otherwise derive from existing group party allegiances while keeping ~80% apolitical

  const alleg = group?.partyAllegiance || group?.allegiance || group?.support || {};
  const weights = {};
  let activeSum = 0;
  activeParties.forEach((p) => {
    const w = Math.max(0, Number(alleg[p.id]) || 0);
    weights[p.id] = w;
    activeSum += w;
  });

  const apolPct = 80;
  const remPool = 100 - apolPct;
  const result = { apolitical: apolPct };

  if (activeSum > 0 && activeParties.length > 0) {
    activeParties.forEach((p) => {
      result[p.id] = Number(((weights[p.id] / activeSum) * remPool).toFixed(1));
    });
  } else if (activeParties.length > 0) {
    const even = Number((remPool / activeParties.length).toFixed(1));
    activeParties.forEach((p) => {
      result[p.id] = even;
    });
  }
  return result;
}

function getPopulationPartyAlignment(scope = state.cloutScope || 'controlled') {
  const { shares: cloutMap } = getOverallInterestGroupClout(scope);
  const groups = state.data?.interestGroups || [];
  const parties = state.data?.parties || [];

  const totals = { apolitical: 0 };
  parties.forEach((p) => {
    if (!isUnvotableParty(p)) totals[p.id] = 0;
  });

  let totalCloutWeight = 0;
  groups.forEach((g) => {
    const weight = Number(cloutMap[g.id]) || 0;
    totalCloutWeight += weight;
    const gAlign = getGroupAlignmentMap(g);
    Object.keys(totals).forEach((pid) => {
      totals[pid] += (gAlign[pid] || 0) * weight;
    });
  });

  const shares = {};
  if (totalCloutWeight > 0) {
    Object.entries(totals).forEach(([pid, val]) => {
      shares[pid] = Number((val / totalCloutWeight).toFixed(1));
    });
  } else {
    shares.apolitical = 80;
  }

  return shares;
}

function getAlignmentEntityMeta(partyId) {
  if (partyId === 'apolitical') {
    return {
      id: 'apolitical',
      name: t('apoliticalLabel'),
      color: '#8E877D',
      unvotable: true
    };
  }
  const p = getParty(partyId);
  return p
    ? { id: p.id, name: pick(p, 'name'), color: p.color || '#6B7280', unvotable: false }
    : null;
}

function renderPopulationAlignmentCharts(focusPartyId = null) {
  const pieEl = $('popAlignmentPie');
  const legendEl = $('popAlignmentLegend');
  const centerValEl = $('popApoliticalPct');
  const scopeTagEl = $('popAlignmentScopeTag');
  const igBarsEl = $('igAlignmentBars');
  const igTitleEl = $('igAlignmentTitle');
  const clearBtn = $('clearAlignmentFilterBtn');
  if (!pieEl || !legendEl || !igBarsEl) return;

  const scope = state.cloutScope || 'controlled';
  const { regionCount } = getOverallInterestGroupClout(scope);
  const popShares = getPopulationPartyAlignment(scope);
  const activePartyId = focusPartyId || state.selectedAlignmentPartyId;

  if (scopeTagEl) {
    scopeTagEl.textContent = `${t(scope === 'controlled' ? 'scopeControlled' : 'scopeGlobal')} · ${t('regionsCounted', { count: regionCount })}`;
  }

  const apolShare = popShares.apolitical ?? 80;
  if (centerValEl) centerValEl.textContent = `${apolShare}%`;

  // Order slices: Apolitical first, then parties descending by share
  const allIds = ['apolitical', ...(state.data?.parties || []).filter((p) => !isUnvotableParty(p)).map((p) => p.id)];
  const slices = allIds
    .map((id) => ({ meta: getAlignmentEntityMeta(id), pct: popShares[id] || 0 }))
    .filter((s) => s.meta && s.pct > 0)
    .sort((a, b) => (a.meta.id === 'apolitical' ? -1 : b.meta.id === 'apolitical' ? 1 : b.pct - a.pct));

  // Build CSS conic-gradient pie chart
  let cursor = 0;
  const gradientStops = slices.map((s, idx) => {
    const start = cursor;
    const end = idx === slices.length - 1 ? 100 : Math.min(100, cursor + s.pct);
    cursor = end;
    return `${s.meta.color} ${start.toFixed(2)}% ${end.toFixed(2)}%`;
  });

  pieEl.style.background = gradientStops.length
    ? `conic-gradient(${gradientStops.join(', ')})`
    : '#ECE8E0';

  // Render clickable pie legend
  legendEl.innerHTML = slices
    .map((s) => {
      const isSelected = state.selectedAlignmentPartyId === s.meta.id;
      const isDimmed = activePartyId && activePartyId !== s.meta.id;
      return `
        <li class="pop-pie-legend-item ${isSelected ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}"
            data-align-party="${escapeHtml(s.meta.id)}">
          <span class="swatch" style="background:${escapeHtml(s.meta.color)}"></span>
          <span class="pop-pie-legend-name">${escapeHtml(s.meta.name)}</span>
          <span class="pop-pie-legend-pct">${s.pct}%</span>
        </li>`;
    })
    .join('');

  // Update Interest Groups breakdown header & clear filter button
  if (clearBtn) clearBtn.hidden = !state.selectedAlignmentPartyId;
  if (igTitleEl) {
    if (activePartyId) {
      const m = getAlignmentEntityMeta(activePartyId);
      igTitleEl.textContent = t('igAlignmentFilterHeading', { party: m?.name || activePartyId });
    } else {
      igTitleEl.textContent = t('igAlignmentHeading');
    }
  }

  // Render Interest Group horizontal breakdown bars
  const groups = state.data?.interestGroups || [];
  igBarsEl.innerHTML = groups
    .map((g) => {
      const gAlign = getGroupAlignmentMap(g);
      const apolVal = gAlign.apolitical ?? 80;

      // Stacked bar segments for each group (Apolitical + each party)
      const stackedHtml = slices
        .map((s) => {
          const val = gAlign[s.meta.id] || 0;
          if (val <= 0) return '';
          const dimmed = activePartyId && activePartyId !== s.meta.id ? 'is-dimmed' : '';
          const highlighted = activePartyId === s.meta.id ? 'is-highlighted' : '';
          return `<span class="ig-align-seg ${dimmed} ${highlighted}"
                        style="width:${val}%;background:${escapeHtml(s.meta.color)}"
                        title="${escapeHtml(s.meta.name)}: ${val}%"></span>`;
        })
        .join('');

      const focusVal = activePartyId ? (gAlign[activePartyId] || 0) : apolVal;
      const focusLabel = activePartyId
        ? `${getAlignmentEntityMeta(activePartyId)?.name}: ${focusVal}%`
        : `${t('apoliticalLabel')}: ${apolVal}%`;

      return `
        <div class="ig-align-row">
          <div class="ig-align-row-top">
            <span class="ig-align-group-name">
              <span class="swatch" style="background:${escapeHtml(g.color || 'var(--ink)')}"></span>
              ${escapeHtml(pick(g, 'name'))}
            </span>
            <span class="ig-align-stat">${escapeHtml(focusLabel)}</span>
          </div>
          <div class="ig-align-track" aria-hidden="true">${stackedHtml}</div>
        </div>`;
    })
    .join('');
  pieEl.style.background = gradientStops.length
    ? `conic-gradient(${gradientStops.join(', ')})`
    : (state.theme === 'dark' ? '#32261E' : '#ECE8E0');
}

function getGroupRadicalismBreakdown(group) {
  const gAlign = getGroupAlignmentMap(group);
  const apolitical = Number(gAlign.apolitical) || 0;
  const activePool = Math.max(0, 100 - apolitical);
  const ideologyIds = getGroupIdeologyIds(group);
  const lawEntries = Object.entries(state.data?.laws || {});

  if (!ideologyIds.length || !lawEntries.length || activePool <= 0) {
    return {
      radicals: 0,
      loyalists: 0,
      neutral: Number(activePool.toFixed(1)),
      apolitical: Number(apolitical.toFixed(1)),
      opposedLaws: [],
      endorsedLaws: []
    };
  }

  let endorsePoints = 0;
  let opposePoints = 0;
  const opposedLaws = [];
  const endorsedLaws = [];

  for (const [catId, cat] of lawEntries) {
    const activeId = getActiveLawId(catId);
    const activeOpt = activeId ? cat?.options?.[activeId] : null;
    if (!activeId || !activeOpt) continue;

    let lawScore = 0;
    for (const id of ideologyIds) {
      const ideo = getIdeology(id);
      if (!ideo?.stances) continue;
      for (const st of ideo.stances) {
        if (st.category !== catId) continue;
        if (Array.isArray(st.stronglyEndorse) && st.stronglyEndorse.includes(activeId)) lawScore += 2;
        else if (Array.isArray(st.endorse) && st.endorse.includes(activeId)) lawScore += 1;
        if (Array.isArray(st.stronglyOppose) && st.stronglyOppose.includes(activeId)) lawScore -= 2;
        else if (Array.isArray(st.oppose) && st.oppose.includes(activeId)) lawScore -= 1;
      }
    }

    if (lawScore < 0) {
      opposePoints += Math.abs(lawScore);
      opposedLaws.push(pick(activeOpt, 'name'));
    } else if (lawScore > 0) {
      endorsePoints += lawScore;
      endorsedLaws.push(pick(activeOpt, 'name'));
    }
  }

  const denom = Math.max(lawEntries.length, endorsePoints + opposePoints, 1);
  const radicals = Number(((activePool * opposePoints) / denom).toFixed(1));
  const loyalists = Number(((activePool * endorsePoints) / denom).toFixed(1));
  const neutral = Number(Math.max(0, activePool - radicals - loyalists).toFixed(1));

  return {
    radicals,
    loyalists,
    neutral,
    apolitical: Number(apolitical.toFixed(1)),
    opposedLaws,
    endorsedLaws
  };
}

function getPopulationRadicalism(scope = state.cloutScope || 'controlled') {
  const { shares: cloutMap, regionCount } = getOverallInterestGroupClout(scope);
  const groups = state.data?.interestGroups || [];
  const totals = { radicals: 0, loyalists: 0, neutral: 0, apolitical: 0 };
  let totalWeight = 0;

  groups.forEach((g) => {
    const weight = Number(cloutMap[g.id]) || 0;
    totalWeight += weight;
    const b = getGroupRadicalismBreakdown(g);
    totals.radicals += b.radicals * weight;
    totals.loyalists += b.loyalists * weight;
    totals.neutral += b.neutral * weight;
    totals.apolitical += b.apolitical * weight;
  });

  if (totalWeight > 0) {
    Object.keys(totals).forEach((k) => {
      totals[k] = Number((totals[k] / totalWeight).toFixed(1));
    });
  } else {
    totals.apolitical = 80;
    totals.neutral = 20;
  }

  return { shares: totals, regionCount };
}

function getMostControversialLaw(scope = state.cloutScope || 'controlled') {
  const { shares: cloutMap } = getOverallInterestGroupClout(scope);
  const groups = state.data?.interestGroups || [];
  const lawEntries = Object.entries(state.data?.laws || {});
  if (!groups.length || !lawEntries.length) return null;

  const lawTotals = {};
  lawEntries.forEach(([catId, cat]) => {
    const activeId = getActiveLawId(catId);
    const activeOpt = activeId ? cat?.options?.[activeId] : null;
    if (activeId && activeOpt) {
      lawTotals[catId] = {
        catId,
        cat,
        optionId: activeId,
        option: activeOpt,
        weightedRadicals: 0,
        opposedGroups: []
      };
    }
  });

  let totalWeight = 0;

  groups.forEach((g) => {
    const weight = Number(cloutMap[g.id]) || 0;
    totalWeight += weight;

    const gAlign = getGroupAlignmentMap(g);
    const apolitical = Number(gAlign.apolitical) || 0;
    const activePool = Math.max(0, 100 - apolitical);
    const ideologyIds = getGroupIdeologyIds(g);
    if (!ideologyIds.length || activePool <= 0) return;

    let endorsePoints = 0;
    let opposePoints = 0;
    const groupLawOppose = {};

    for (const [catId] of lawEntries) {
      const activeId = lawTotals[catId]?.optionId;
      if (!activeId) continue;

      let lawScore = 0;
      for (const id of ideologyIds) {
        const ideo = getIdeology(id);
        if (!ideo?.stances) continue;
        for (const st of ideo.stances) {
          if (st.category !== catId) continue;
          if (Array.isArray(st.stronglyEndorse) && st.stronglyEndorse.includes(activeId)) lawScore += 2;
          else if (Array.isArray(st.endorse) && st.endorse.includes(activeId)) lawScore += 1;
          if (Array.isArray(st.stronglyOppose) && st.stronglyOppose.includes(activeId)) lawScore -= 2;
          else if (Array.isArray(st.oppose) && st.oppose.includes(activeId)) lawScore -= 1;
        }
      }

      if (lawScore < 0) {
        const absScore = Math.abs(lawScore);
        opposePoints += absScore;
        groupLawOppose[catId] = absScore;
      } else if (lawScore > 0) {
        endorsePoints += lawScore;
      }
    }

    const denom = Math.max(lawEntries.length, endorsePoints + opposePoints, 1);

    Object.entries(groupLawOppose).forEach(([catId, absScore]) => {
      const groupRadPct = (activePool * absScore) / denom;
      lawTotals[catId].weightedRadicals += groupRadPct * weight;
      lawTotals[catId].opposedGroups.push({
        name: pick(g, 'name'),
        color: g.color || 'var(--ink)',
        pct: Number(groupRadPct.toFixed(1)),
        strong: absScore >= 2
      });
    });
  });

  const ranked = Object.values(lawTotals)
    .map((entry) => ({
      ...entry,
      radicalPct: totalWeight > 0 ? Number((entry.weightedRadicals / totalWeight).toFixed(1)) : 0,
      opposedGroups: entry.opposedGroups.sort((a, b) => b.pct - a.pct)
    }))
    .sort((a, b) => b.radicalPct - a.radicalPct || b.opposedGroups.length - a.opposedGroups.length);

  return ranked[0] || null;
}

function getRadicalStatusMeta(statusId) {
  const isDark = state.theme === 'dark';
  const map = {
    radicals: {
      id: 'radicals',
      name: t('radicalsLabel'),
      color: isDark ? '#E05252' : '#DC2626'
    },
    loyalists: {
      id: 'loyalists',
      name: t('loyalistsLabel'),
      color: isDark ? '#4ADE80' : '#16A34A'
    },
    neutral: {
      id: 'neutral',
      name: t('neutralActiveLabel'),
      color: isDark ? '#D4AF6A' : '#D97706'
    },
    apolitical: {
      id: 'apolitical',
      name: t('apoliticalLabel'),
      color: '#8E877D'
    }
  };
  return map[statusId] || null;
}

function renderRadicalsChart(focusStatus = null) {
  const pieEl = $('radicalsPie');
  const legendEl = $('radicalsLegend');
  const centerValEl = $('radicalsCenterVal');
  const centerLblEl = $('radicalsCenterLbl');
  const scopeTagEl = $('radicalsScopeTag');
  const igBarsEl = $('igRadicalsBars');
  const igTitleEl = $('igRadicalsTitle');
  const clearBtn = $('clearRadicalsFilterBtn');
  if (!pieEl || !legendEl || !igBarsEl) return;

  const scope = state.cloutScope || 'controlled';
  const { shares, regionCount } = getPopulationRadicalism(scope);
  const activeStatus = focusStatus || state.selectedRadicalStatus;

  if (scopeTagEl) {
    scopeTagEl.textContent = `${t(scope === 'controlled' ? 'scopeControlled' : 'scopeGlobal')} · ${t('regionsCounted', { count: regionCount })}`;
  }

  const centerStatus = activeStatus || 'radicals';
  const centerMeta = getRadicalStatusMeta(centerStatus);
  if (centerValEl) centerValEl.textContent = `${shares[centerStatus] ?? 0}%`;
  if (centerLblEl && centerMeta) centerLblEl.textContent = centerMeta.name;

  const order = ['radicals', 'loyalists', 'neutral', 'apolitical'];
  const slices = order
    .map((id) => ({ meta: getRadicalStatusMeta(id), pct: shares[id] || 0 }))
    .filter((s) => s.meta && s.pct > 0);

  let cursor = 0;
  const stops = slices.map((s, idx) => {
    const start = cursor;
    const end = idx === slices.length - 1 ? 100 : Math.min(100, cursor + s.pct);
    cursor = end;
    return `${s.meta.color} ${start.toFixed(2)}% ${end.toFixed(2)}%`;
  });

  pieEl.style.background = stops.length
    ? `conic-gradient(${stops.join(', ')})`
    : (state.theme === 'dark' ? '#32261E' : '#ECE8E0');

  legendEl.innerHTML = order
    .map((id) => {
      const meta = getRadicalStatusMeta(id);
      const pct = shares[id] || 0;
      const isSelected = state.selectedRadicalStatus === id;
      const isDimmed = activeStatus && activeStatus !== id;
      return `
        <li class="pop-pie-legend-item ${isSelected ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}"
            data-radical-status="${escapeHtml(id)}">
          <span class="swatch" style="background:${escapeHtml(meta.color)}"></span>
          <span class="pop-pie-legend-name">${escapeHtml(meta.name)}</span>
          <span class="pop-pie-legend-pct">${pct}%</span>
        </li>`;
    })
    .join('');

  if (clearBtn) clearBtn.hidden = !state.selectedRadicalStatus;
  if (igTitleEl) {
    if (activeStatus) {
      const m = getRadicalStatusMeta(activeStatus);
      igTitleEl.textContent = t('igRadicalsFilterHeading', { status: m?.name || activeStatus });
    } else {
      igTitleEl.textContent = t('igRadicalsHeading');
    }
  }

  const groups = (state.data?.interestGroups || [])
    .map((g) => ({ group: g, breakdown: getGroupRadicalismBreakdown(g) }))
    .sort((a, b) => b.breakdown.radicals - a.breakdown.radicals);

  igBarsEl.innerHTML = groups
    .map(({ group: g, breakdown }) => {
      const stackedHtml = order
        .map((id) => {
          const meta = getRadicalStatusMeta(id);
          const val = breakdown[id] || 0;
          if (val <= 0) return '';
          const dimmed = activeStatus && activeStatus !== id ? 'is-dimmed' : '';
          const highlighted = activeStatus === id ? 'is-highlighted' : '';
          return `<span class="ig-align-seg ${dimmed} ${highlighted}"
                        style="width:${val}%;background:${escapeHtml(meta.color)}"
                        title="${escapeHtml(meta.name)}: ${val}%"></span>`;
        })
        .join('');

      const focusKey = activeStatus || 'radicals';
      const focusMeta = getRadicalStatusMeta(focusKey);
      const focusVal = breakdown[focusKey] || 0;

      const lawReason = breakdown.opposedLaws.length
        ? t('radicalizedByLaws', { laws: breakdown.opposedLaws.join(', ') })
        : breakdown.endorsedLaws.length
          ? t('pleasedByLaws', { laws: breakdown.endorsedLaws.join(', ') })
          : t('noIdeologyNeutral');

      return `
        <div class="ig-align-row">
          <div class="ig-align-row-top">
            <span class="ig-align-group-name">
              <span class="swatch" style="background:${escapeHtml(g.color || 'var(--ink)')}"></span>
              ${escapeHtml(pick(g, 'name'))}
            </span>
            <span class="ig-align-stat">${escapeHtml(focusMeta.name)}: ${focusVal}%</span>
          </div>
          <div class="ig-align-track" aria-hidden="true">${stackedHtml}</div>
          <div class="ig-radical-reason">${escapeHtml(lawReason)}</div>
        </div>`;
    })
    .join('');
    const controversialBox = $('mostControversialLawBox');
if (controversialBox) {
  const topLaw = getMostControversialLaw(scope);
  if (!topLaw || topLaw.radicalPct <= 0) {
    controversialBox.innerHTML = `
      <div class="controversial-law-kicker">${escapeHtml(t('mostControversialLaw'))}</div>
      <p class="controversial-law-empty">${escapeHtml(t('noControversialLaws'))}</p>
    `;
  } else {
    const icon = topLaw.option.icon || topLaw.cat.icon || '⚖';
    const chipsHtml = topLaw.opposedGroups
      .map(
        (g) => `
          <span class="law-reaction-chip ${g.strong ? 'is-strong' : ''}">
            <span class="swatch" style="background:${escapeHtml(g.color)}"></span>
            <span>${escapeHtml(g.name)}</span>
          </span>`
      )
      .join('');

    controversialBox.innerHTML = `
      <div class="controversial-law-top">
        <span class="controversial-law-kicker">${escapeHtml(t('mostControversialLaw'))}</span>
        <span class="controversial-law-badge">${escapeHtml(t('radicalsCaused', { pct: topLaw.radicalPct }))}</span>
      </div>
      <button type="button" class="controversial-law-btn" data-open-law-cat="${escapeHtml(topLaw.catId)}">
        <span class="v3-law-mini-emblem" aria-hidden="true">${escapeHtml(icon)}</span>
        <div class="controversial-law-info">
          <span class="controversial-law-cat">${escapeHtml(pick(topLaw.cat, 'name'))}</span>
          <strong class="controversial-law-name">${escapeHtml(pick(topLaw.option, 'name'))}</strong>
        </div>
        <span class="v3-law-slot-chevron" aria-hidden="true">›</span>
      </button>
      <div class="controversial-law-groups">
        <span class="law-reaction-lbl">${escapeHtml(t('igOpposeLabel'))}:</span>
        <div class="law-reaction-chips">${chipsHtml}</div>
      </div>
    `;

    const openBtn = controversialBox.querySelector('[data-open-law-cat]');
    if (openBtn) {
      openBtn.addEventListener('click', () => openLawCategoryModal(topLaw.catId));
    }
  }
}
}


/* ---------------- SITE CHROME ---------------- */

function renderSiteMeta() {
  const site = state.data?.site || {};
  const title =
    pick(site, 'siteTitle') || pick(site, 'name') || pick(state.data, 'siteTitle');

  if ($('siteTitle') && title) $('siteTitle').textContent = title;
  if ($('footerTitle') && title) $('footerTitle').textContent = title;

  const edition = pick(site, 'edition');
  if ($('editionDate') && edition) $('editionDate').textContent = edition;

  if ($('todayDate')) {
    const localeMap = { en: 'en-US', ru: 'ru-RU', uz: 'uz-Latn-UZ' };
    $('todayDate').textContent = new Date().toLocaleDateString(
      localeMap[state.lang] || 'en-US',
      { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }
    );
  }

  const telegramUrl = site.telegramUrl || 'https://t.me/+vNRX4_hP69xlNjIy';
  document.querySelectorAll('[data-telegram]').forEach((el) => {
    el.href = telegramUrl;
    el.target = '_blank';
    el.rel = 'noopener noreferrer';
  });
}

/* ---------------- IDEOLOGY ---------------- */

function getIdeology(id) {
  const registry = state.data?.ideologies;
  if (!registry) return null;
  if (Array.isArray(registry)) return registry.find((item) => item.id === id) || null;
  return registry[id] || null;
}

function getAllIdeologies() {
  const registry = state.data?.ideologies;
  if (!registry) return [];
  const list = Array.isArray(registry)
    ? registry
    : Object.entries(registry).map(([id, item]) => ({ id, ...item }));
  return list
    .filter((item) => item && item.id)
    .sort((a, b) => pick(a, 'name').localeCompare(pick(b, 'name')));
}

function getAllIdeologies() {
  const registry = state.data?.ideologies;
  if (!registry) return [];
  const list = Array.isArray(registry)
    ? registry
    : Object.entries(registry).map(([id, item]) => ({ id, ...item }));
  return list
    .filter((item) => item && item.id)
    .sort((a, b) => pick(a, 'name').localeCompare(pick(b, 'name')));
}

function getGroupIdeologyIds(group) {
  if (!group) return [];
  const override = state.igIdeologyOverrides?.[group.id];
  const raw = Array.isArray(override) ? override : group.ideologies || [];
  return raw.map((item) => (typeof item === 'string' ? item : item?.id)).filter(Boolean);
}

// Dynamic runtime helpers — call any of these later from events/console/UI

function isUnvotableParty(party) {
  return Boolean(party?.unvotable || party?.id === 'apolitical');
}

function getVotableParties() {
  return (state.data?.parties || []).filter((p) => !isUnvotableParty(p));
}

function setGroupIdeologies(groupId, ideologyIds) {
  state.igIdeologyOverrides[groupId] = [...ideologyIds];
  renderInterestGroups();
  renderLawsPage();
  renderRadicalsChart()
}

function addGroupIdeology(groupId, ideologyId) {
  const group = (state.data?.interestGroups || []).find((g) => g.id === groupId);
  if (!group) return;
  const current = new Set(getGroupIdeologyIds(group));
  current.add(ideologyId);
  setGroupIdeologies(groupId, [...current]);
}

function removeGroupIdeology(groupId, ideologyId) {
  const group = (state.data?.interestGroups || []).find((g) => g.id === groupId);
  if (!group) return;
  setGroupIdeologies(
    groupId,
    getGroupIdeologyIds(group).filter((id) => id !== ideologyId)
  );
}

function formatLawList(items) {
  if (!Array.isArray(items) || !items.length) return '';
  if (items.length === 1) return escapeHtml(items[0]);
  const andWord = state.lang === 'ru' ? ' и ' : state.lang === 'uz' ? ' va ' : ', and ';
  if (items.length === 2) {
    const twoJoin = state.lang === 'en' ? ' and ' : andWord;
    return `${escapeHtml(items[0])}${twoJoin}${escapeHtml(items[1])}`;
  }
  const head = items.slice(0, -1).map(escapeHtml).join(', ');
  return `${head}${andWord}${escapeHtml(items[items.length - 1])}`;
}

function getLawCategory(catId) {
  return state.data?.laws?.[catId] || state.data?.popularStances?.[catId] || null;
}

function getLawOption(lawId) {
  const registries = [state.data?.laws, state.data?.popularStances].filter(Boolean);
  for (const reg of registries) {
    for (const [catId, cat] of Object.entries(reg)) {
      if (cat?.options?.[lawId]) {
        return {
          ...cat.options[lawId],
          categoryId: catId,
          categoryObj: cat,
          isPopularStance: Boolean(cat.isPopularStance)
        };
      }
    }
  }
  return null;
}

function resolveStanceCategoryName(st) {
  const cat = getLawCategory(st.category);
  if (cat) return pick(cat, 'name');
  return pick(st, 'category');
}

function resolveStanceLawItems(st, tierKey) {
  const rawList = pick(st, tierKey);
  if (!Array.isArray(rawList) || !rawList.length) return [];

  return rawList.map((entry) => {
    const preset = getLawOption(entry);
    if (preset) {
      const label = escapeHtml(pick(preset, 'name'));
      return `<span class="v3-law-term" tabindex="0" data-law-id="${escapeHtml(preset.id)}">${label}</span>`;
    }
    return escapeHtml(entry);
  });
}

function formatLawHtmlList(items) {
  if (!Array.isArray(items) || !items.length) return '';
  if (items.length === 1) return items[0];
  const andWord = state.lang === 'ru' ? ' и ' : state.lang === 'uz' ? ' va ' : ', and ';
  if (items.length === 2) {
    const twoJoin = state.lang === 'en' ? ' and ' : andWord;
    return `${items[0]}${twoJoin}${items[1]}`;
  }
  return `${items.slice(0, -1).join(', ')}${andWord}${items[items.length - 1]}`;
}

function showLawHoverCard(lawId, anchorEl) {
  const card = $('lawHoverCard');
  const titleEl = $('lawHoverTitle');
  const catEl = $('lawHoverCat');
  const descEl = $('lawHoverDesc');
  const reqEl = $('lawHoverReq');
  const law = getLawOption(lawId);
  if (!card || !anchorEl || !law) return;

  if (titleEl) titleEl.textContent = pick(law, 'name');
  if (catEl) catEl.textContent = law.categoryObj ? pick(law.categoryObj, 'name') : '';
  if (descEl) descEl.textContent = pick(law, 'desc') || '';

  const reqText = pick(law, 'requires');
  if (reqEl) {
    if (reqText) {
      reqEl.textContent = reqText;
      reqEl.hidden = false;
    } else {
      reqEl.hidden = true;
    }
  }

  card.hidden = false;

  const rect = anchorEl.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const gap = 8;

  let left = rect.left + rect.width / 2 - cardRect.width / 2;
  left = Math.max(12, Math.min(left, window.innerWidth - cardRect.width - 12));

  let top = rect.top - cardRect.height - gap;
  if (top < 12) {
    top = rect.bottom + gap;
  }

  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(top)}px`;
}

function hideLawHoverCard() {
  const card = $('lawHoverCard');
  if (card && !card.hidden) {
    card.hidden = true;
  }
}

function getPartyIdeologyIds(party) {
  if (!party) return [];
  const override = state.partyIdeologyOverrides?.[party.id];
  const raw = Array.isArray(override) ? override : party.ideologies || [];
  return raw.map((item) => (typeof item === 'string' ? item : item?.id)).filter(Boolean);
}

function setPartyIdeologies(partyId, ideologyIds) {
  state.partyIdeologyOverrides[partyId] = [...ideologyIds];
  renderParties();
  renderLawsPage();
}

function addPartyIdeology(partyId, ideologyId) {
  const party = getParty(partyId);
  if (!party) return;
  const current = new Set(getPartyIdeologyIds(party));
  current.add(ideologyId);
  setPartyIdeologies(partyId, [...current]);
}

function removePartyIdeology(partyId, ideologyId) {
  const party = getParty(partyId);
  if (!party) return;
  setPartyIdeologies(
    partyId,
    getPartyIdeologyIds(party).filter((id) => id !== ideologyId)
  );
}

function openIdeologyModal(ideologyId) {
  hideIdeologyHoverCard();
  hideLawHoverCard();
  const modal = $('ideologyModal');
  const titleEl = $('ideologyModalTitle');
  const iconEl = $('ideologyModalIcon');
  const bodyEl = $('ideologyModalBody');
  const ideology = getIdeology(ideologyId);
  if (!modal || !bodyEl || !ideology) return;

  if (titleEl) titleEl.textContent = pick(ideology, 'name');
  if (iconEl) iconEl.textContent = ideology.icon || '◆';

  const stanceTiers = [
    { key: 'stronglyEndorse', labelKey: 'stronglyEndorse', cls: 'is-strongly-endorse' },
    { key: 'endorse', labelKey: 'endorse', cls: 'is-endorse' },
    { key: 'neutral', labelKey: 'neutralTowards', cls: 'is-neutral' },
    { key: 'oppose', labelKey: 'oppose', cls: 'is-oppose' },
    { key: 'stronglyOppose', labelKey: 'stronglyOppose', cls: 'is-strongly-oppose' }
  ];

  const stancesHtml = (ideology.stances || [])
    .map((st) => {
      const catObj = getLawCategory(st.category);
      const headingKey = catObj?.isPopularStance ? 'popularStancePrefix' : 'stanceOn';
      const headingClass = catObj?.isPopularStance
        ? 'v3-stance-cat v3-stance-cat--popular'
        : 'v3-stance-cat';

      const rows = stanceTiers
        .map((tier) => {
          const lawItems = resolveStanceLawItems(st, tier.key);
          if (!lawItems.length) return '';
          return `
            <li class="v3-stance-row">
              <span class="v3-stance-verb ${tier.cls}">${escapeHtml(t(tier.labelKey))}</span>
              <span class="v3-stance-laws">${formatLawHtmlList(lawItems)}</span>
            </li>`;
        })
        .filter(Boolean)
        .join('');

      if (!rows) return '';
      return `
        <div class="v3-stance-block">
          <div class="${headingClass}">${escapeHtml(t(headingKey, { category: resolveStanceCategoryName(st) }))}</div>
          <ul class="v3-stance-list">${rows}</ul>
        </div>`;
    })
    .join('');

  const igHolders = (state.data?.interestGroups || []).filter((g) =>
    getGroupIdeologyIds(g).includes(ideology.id)
  );

  const holdersHtml = igHolders.length
    ? `<div class="v3-ideology-holders">
         <span class="v3-holders-label">${escapeHtml(t('heldByGroups'))}:</span>
         <div class="v3-holders-chips">
           ${igHolders
      .map(
        (g) => `
               <span class="v3-holder-chip">
                 <span class="swatch" style="background:${escapeHtml(g.color || 'var(--ink)')}"></span>
                 <span>${escapeHtml(pick(g, 'name'))}</span>
               </span>`
      )
      .join('')}
         </div>
       </div>`
    : '';

  const partyHolders = (state.data?.parties || []).filter((p) =>
    getPartyIdeologyIds(p).includes(ideology.id)
  );

  const partyHoldersHtml = partyHolders.length
    ? `<div class="v3-ideology-holders">
         <span class="v3-holders-label">${escapeHtml(t('adoptedByParties'))}:</span>
         <div class="v3-holders-chips">
           ${partyHolders
      .map(
        (p) => `
               <span class="v3-holder-chip">
                 <span class="swatch" style="background:${escapeHtml(p.color || 'var(--ink)')}"></span>
                 <span>${escapeHtml(pick(p, 'name'))}</span>
               </span>`
      )
      .join('')}
         </div>
       </div>`
    : '';

  bodyEl.innerHTML = `
    <p class="v3-ideology-desc">${escapeHtml(pick(ideology, 'description'))}</p>
    ${stancesHtml || ''}
    ${holdersHtml}
    ${partyHoldersHtml}
  `;

  modal.hidden = false;
  document.documentElement.classList.add('modal-open');
}

function closeIdeologyModal() {
  hideLawHoverCard();
  const modal = $('ideologyModal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  document.documentElement.classList.remove('modal-open');
}

/* ---------------- LAWS & REFORMS PAGE ---------------- */

function getActiveLawId(catId) {
  const cat = state.data?.laws?.[catId];
  if (!cat?.options) return null;
  const chosen = state.activeLaws?.[catId] || state.data?.activeLaws?.[catId];
  if (chosen && cat.options[chosen]) return chosen;
  return Object.keys(cat.options)[0] || null;
}

// Admin-ready helpers for dynamic law updates
function setLawAdminMode(enabled) {
  state.isLawAdmin = Boolean(enabled);
  const resetBtn = $('resetLawsBtn');
  if (resetBtn) resetBtn.hidden = !state.isLawAdmin;
  renderLawsPage();
  if (state.inspectedLawCatId) {
    openLawCategoryModal(state.inspectedLawCatId);
  }
}

function setActiveLaw(catId, optionId) {
  const cat = state.data?.laws?.[catId];
  if (!cat?.options?.[optionId]) return false;

  state.activeLaws[catId] = optionId;
  renderLawsPage();

  if (state.inspectedLawCatId === catId) {
    openLawCategoryModal(catId);
  }

  window.dispatchEvent(
    new CustomEvent('turkestan:lawChanged', {
      detail: {
        categoryId: catId,
        lawId: optionId,
        activeLaws: getResolvedActiveLaws()
      }
    })
  );
  return true;
}

function setActiveLaws(lawsMap = {}) {
  if (!lawsMap || typeof lawsMap !== 'object') return;
  Object.entries(lawsMap).forEach(([catId, optionId]) => {
    if (state.data?.laws?.[catId]?.options?.[optionId]) {
      state.activeLaws[catId] = optionId;
    }
  });
  renderLawsPage();
  if (state.inspectedLawCatId) {
    openLawCategoryModal(state.inspectedLawCatId);
  }
}

function resetActiveLaws() {
  state.activeLaws = {};
  renderLawsPage();
  if (state.inspectedLawCatId) {
    openLawCategoryModal(state.inspectedLawCatId);
  }
}

function getResolvedActiveLaws() {
  const resolved = {};
  Object.keys(state.data?.laws || {}).forEach((catId) => {
    resolved[catId] = getActiveLawId(catId);
  });
  return resolved;
}

function getLawReactionBreakdown(catId, optionId) {
  const endorse = [];
  const oppose = [];

  const scoreIdeologies = (ideologyIds) => {
    let score = 0;
    for (const id of ideologyIds) {
      const ideo = getIdeology(id);
      if (!ideo?.stances) continue;
      for (const st of ideo.stances) {
        if (st.category !== catId) continue;
        if (Array.isArray(st.stronglyEndorse) && st.stronglyEndorse.includes(optionId)) score += 2;
        else if (Array.isArray(st.endorse) && st.endorse.includes(optionId)) score += 1;
        if (Array.isArray(st.stronglyOppose) && st.stronglyOppose.includes(optionId)) score -= 2;
        else if (Array.isArray(st.oppose) && st.oppose.includes(optionId)) score -= 1;
      }
    }
    return score;
  };

  (state.data?.interestGroups || []).forEach((g) => {
    const score = scoreIdeologies(getGroupIdeologyIds(g));
    if (score > 0) endorse.push({ name: pick(g, 'name'), color: g.color || 'var(--ink)', strong: score >= 2 });
    else if (score < 0) oppose.push({ name: pick(g, 'name'), color: g.color || 'var(--ink)', strong: score <= -2 });
  });

  (state.data?.parties || [])
    .filter((p) => !isUnvotableParty(p))
    .forEach((p) => {
      const score = scoreIdeologies(getPartyIdeologyIds(p));
      if (score > 0) endorse.push({ name: pick(p, 'shortName') || pick(p, 'name'), color: p.color || 'var(--ink)', strong: score >= 2 });
      else if (score < 0) oppose.push({ name: pick(p, 'shortName') || pick(p, 'name'), color: p.color || 'var(--ink)', strong: score <= -2 });
    });

  return { endorse, oppose };
}

function renderReactionChipsHtml(catId, optionId) {
  const { endorse, oppose } = getLawReactionBreakdown(catId, optionId);
  if (!endorse.length && !oppose.length) return '';

  const renderGroup = (items, label, cls) =>
    items.length
      ? `<div class="law-reaction-row ${cls}">
           <span class="law-reaction-lbl">${escapeHtml(label)}:</span>
           <div class="law-reaction-chips">
             ${items
        .map(
          (item) => `
                 <span class="law-reaction-chip ${item.strong ? 'is-strong' : ''}">
                   <span class="swatch" style="background:${escapeHtml(item.color)}"></span>
                   <span>${escapeHtml(item.name)}</span>
                 </span>`
        )
        .join('')}
           </div>
         </div>`
      : '';

  return `
    <div class="law-reactions">
      ${renderGroup(endorse, t('igEndorseLabel'), 'is-endorse')}
      ${renderGroup(oppose, t('igOpposeLabel'), 'is-oppose')}
    </div>`;
}

function renderLawsPage() {
  const lawsGrid = $('lawsGrid');
  const stancesGrid = $('popularStancesGrid');
  const resetBtn = $('resetLawsBtn');
  if (resetBtn) resetBtn.hidden = !state.isLawAdmin;
  if (!lawsGrid || !state.data?.laws) return;

  lawsGrid.innerHTML = Object.entries(state.data.laws)
    .map(([catId, cat]) => {
      const activeId = getActiveLawId(catId);
      const activeOpt = activeId ? cat.options[activeId] : null;
      const totalOptions = Object.keys(cat.options || {}).length;
      const icon = activeOpt?.icon || cat.icon || '⚖';
      const { endorse, oppose } = activeId
        ? getLawReactionBreakdown(catId, activeId)
        : { endorse: [], oppose: [] };

      const dotsHtml = [
        ...endorse.map((i) => `<span class="v3-slot-dot is-endorse" style="background:${escapeHtml(i.color)}" title="${escapeHtml(t('igEndorseLabel'))}: ${escapeHtml(i.name)}"></span>`),
        ...oppose.map((i) => `<span class="v3-slot-dot is-oppose" style="background:${escapeHtml(i.color)}" title="${escapeHtml(t('igOpposeLabel'))}: ${escapeHtml(i.name)}"></span>`)
      ].join('');

      return `
        <button type="button"
                class="v3-law-slot"
                data-open-law-cat="${escapeHtml(catId)}"
                aria-haspopup="dialog">
          <div class="v3-law-slot-emblem" aria-hidden="true">${escapeHtml(icon)}</div>
          <div class="v3-law-slot-body">
            <div class="v3-law-slot-top">
              <span class="v3-law-slot-cat">${escapeHtml(pick(cat, 'name'))}</span>
              <span class="v3-law-slot-badge">${escapeHtml(t('enactedBadge'))}</span>
            </div>
            <div class="v3-law-slot-name">
              ${escapeHtml(activeOpt ? pick(activeOpt, 'name') : '—')}
            </div>
            <div class="v3-law-slot-foot">
              <span class="v3-law-slot-hint">${escapeHtml(t('viewOptionsHint', { count: totalOptions }))}</span>
              ${dotsHtml ? `<span class="v3-slot-dots">${dotsHtml}</span>` : ''}
            </div>
          </div>
          <span class="v3-law-slot-chevron" aria-hidden="true">›</span>
        </button>`;
    })
    .join('');

  if (stancesGrid && state.data?.popularStances) {
    stancesGrid.innerHTML = Object.entries(state.data.popularStances)
      .map(([catId, cat]) => {
        const optionsHtml = Object.entries(cat.options || {})
          .map(
            ([optId, opt]) => `
            <div class="law-alt-item">
              <div class="law-alt-head">
                <strong class="law-alt-title">${escapeHtml(pick(opt, 'name'))}</strong>
                <span class="law-req-pill has-req">${escapeHtml(t('cannotEnactManually'))}</span>
              </div>
              <p class="law-opt-desc">${escapeHtml(pick(opt, 'desc'))}</p>
              ${renderReactionChipsHtml(catId, optId)}
            </div>`
          )
          .join('');

        return `
          <article class="law-category-card law-category-card--stance">
            <div class="law-cat-header">
              <h3 class="law-cat-title">${escapeHtml(pick(cat, 'name'))}</h3>
            </div>
            <div class="law-alt-list">${optionsHtml}</div>
          </article>`;
      })
      .join('');
  }
  renderRadicalsChart()
}

function openLawCategoryModal(catId) {
  hideIdeologyHoverCard();
  hideLawHoverCard();

  const modal = $('lawInspectorModal');
  const titleEl = $('lawModalTitle');
  const iconEl = $('lawModalIcon');
  const countEl = $('lawModalCount');
  const bodyEl = $('lawInspectorModalBody');
  const cat = state.data?.laws?.[catId];
  if (!modal || !bodyEl || !cat) return;

  state.inspectedLawCatId = catId;

  const activeId = getActiveLawId(catId);
  const activeOpt = activeId ? cat.options[activeId] : null;
  const allEntries = Object.entries(cat.options || {});
  const otherEntries = allEntries.filter(([optId]) => optId !== activeId);

  if (titleEl) titleEl.textContent = pick(cat, 'name');
  if (iconEl) iconEl.textContent = activeOpt?.icon || cat.icon || '⚖';
  if (countEl) countEl.textContent = t('viewOptionsHint', { count: allEntries.length });

  const activeReq = activeOpt ? pick(activeOpt, 'requires') : '';
  const activeHtml = activeOpt
    ? `<div class="v3-law-enacted-card">
         <div class="law-active-top">
           <span class="law-status-pill is-active">${escapeHtml(t('currentlyEnacted'))}</span>
           <span class="law-req-pill ${activeReq ? 'has-req' : ''}">
             ${escapeHtml(activeReq || t('noPrerequisites'))}
           </span>
         </div>
         <div class="v3-law-option-title-row">
           <span class="v3-law-mini-emblem" aria-hidden="true">${escapeHtml(activeOpt.icon || cat.icon || '⚖')}</span>
           <h4 class="law-active-title">${escapeHtml(pick(activeOpt, 'name'))}</h4>
         </div>
         <p class="law-opt-desc">${escapeHtml(pick(activeOpt, 'desc'))}</p>
         ${renderReactionChipsHtml(catId, activeId)}
       </div>`
    : '';

  const alternativesHtml = otherEntries.length
    ? `<div class="v3-law-options-section">
         <div class="v3-law-options-head">
           <span class="law-alt-heading">${escapeHtml(t('otherOptionsHeading'))}</span>
           ${!state.isLawAdmin ? `<span class="v3-law-readonly-note">${escapeHtml(t('readOnlyLawNotice'))}</span>` : ''}
         </div>
         <div class="law-alt-list">
           ${otherEntries
      .map(([optId, opt]) => {
        const reqText = pick(opt, 'requires');
        const actionHtml = state.isLawAdmin
          ? `<button type="button"
                            class="btn-secondary law-enact-btn"
                            data-enact-cat="${escapeHtml(catId)}"
                            data-enact-law="${escapeHtml(optId)}">
                      ${escapeHtml(t('enactLawBtn'))}
                    </button>`
          : `<span class="v3-law-alt-badge">${escapeHtml(t('alternativeOptionBadge'))}</span>`;

        return `
                 <div class="law-alt-item v3-law-option-card">
                   <div class="law-alt-head">
                     <div class="v3-law-option-title-row">
                       <span class="v3-law-mini-emblem" aria-hidden="true">${escapeHtml(opt.icon || cat.icon || '⚖')}</span>
                       <div>
                         <strong class="law-alt-title">${escapeHtml(pick(opt, 'name'))}</strong>
                         <div class="law-req-pill ${reqText ? 'has-req' : ''}">
                           ${escapeHtml(reqText || t('noPrerequisites'))}
                         </div>
                       </div>
                     </div>
                     ${actionHtml}
                   </div>
                   <p class="law-opt-desc">${escapeHtml(pick(opt, 'desc'))}</p>
                   ${renderReactionChipsHtml(catId, optId)}
                 </div>`;
      })
      .join('')}
         </div>
       </div>`
    : '';

  bodyEl.innerHTML = `${activeHtml}${alternativesHtml}`;
  modal.hidden = false;
  document.documentElement.classList.add('modal-open');
}

function closeLawCategoryModal() {
  const modal = $('lawInspectorModal');
  state.inspectedLawCatId = null;
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  if ($('ideologyModal')?.hidden !== false) {
    document.documentElement.classList.remove('modal-open');
  }
}




function getOverallInterestGroupClout(scope = state.cloutScope || 'controlled') {
  const sums = {};
  let regionCount = 0;

  Object.entries(state.data?.states || {}).forEach(([id, region]) => {
    if (!region?.interestGroups) return;
    if (id === 'Aral' || id === 'Aral_Sea' || id === 'AralSea') return;
    if (scope === 'controlled' && region.nonVoting) return;

    regionCount += 1;
    Object.entries(region.interestGroups).forEach(([gid, val]) => {
      sums[gid] = (sums[gid] || 0) + Number(val);
    });
  });

  const shares = {};
  if (regionCount > 0) {
    Object.entries(sums).forEach(([gid, total]) => {
      shares[gid] = Number((total / regionCount).toFixed(1));
    });
  }
  return { shares, regionCount };
}

function renderInterestGroups() {
  const grid = $('interestGroupsGrid');
  const barEl = $('overallIgBar');
  const legendEl = $('overallIgLegend');
  const labelEl = $('overallIgLabel');
  const countEl = $('overallIgRegionCount');
  const groups = state.data?.interestGroups;
  if (!grid || !Array.isArray(groups)) return;

  const scope = state.cloutScope || 'controlled';
  const { shares: cloutMap, regionCount } = getOverallInterestGroupClout(scope);

  // Sync toggle buttons, heading label, and counted-regions badge
  document.querySelectorAll('[data-clout-scope]').forEach((btn) => {
    const active = btn.dataset.cloutScope === scope;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  if (labelEl) {
    labelEl.textContent = t(
      scope === 'controlled' ? 'overallCloutLabelControlled' : 'overallCloutLabelGlobal'
    );
  }
  if (countEl) {
    countEl.textContent = t('regionsCounted', { count: regionCount });
  }

  const ranked = groups
    .map((g) => ({ group: g, pct: cloutMap[g.id] || 0 }))
    .sort((a, b) => b.pct - a.pct);

  if (barEl) {
    barEl.innerHTML = ranked
      .filter((item) => item.pct > 0)
      .map(
        ({ group, pct }) =>
          `<span class="overall-ig-seg" style="flex:${pct} 1 0%;background:${escapeHtml(group.color || 'var(--ink)')}" title="${escapeHtml(pick(group, 'name'))}: ${pct}%"></span>`
      )
      .join('');
  }

  if (legendEl) {
    legendEl.innerHTML = ranked
      .filter((item) => item.pct > 0)
      .map(
        ({ group, pct }) => `
        <li class="overall-ig-legend-item">
          <span class="swatch" style="background:${escapeHtml(group.color || 'var(--ink)')}"></span>
          <span class="overall-ig-legend-name">${escapeHtml(pick(group, 'name'))}</span>
          <span class="overall-ig-legend-val">${pct}%</span>
        </li>`
      )
      .join('');
  }

  grid.innerHTML = ranked
    .map(({ group: g, pct }) => {
      const ideologyObjs = getGroupIdeologyIds(g)
        .map((id) => getIdeology(id))
        .filter(Boolean);

      const traitsHtml = ideologyObjs.length
        ? `<div class="ig-traits-wrap">
             <div class="ig-section-label">${escapeHtml(t('ideologiesLabel'))}</div>
             <div class="ig-ideology-pills">
               ${ideologyObjs
          .map(
            (ideo) => `
                   <button type="button" class="ig-ideology-btn" data-ideology-id="${escapeHtml(ideo.id)}">
                     <span class="ig-trait-icon" aria-hidden="true">${escapeHtml(ideo.icon || '◆')}</span>
                     <span class="ig-trait-title">${escapeHtml(pick(ideo, 'name'))}</span>
                   </button>`
          )
          .join('')}
             </div>
           </div>`
        : '';

      const supportEntries = Object.entries(g.support || {})
        .map(([partyId, val]) => ({
          partyId,
          pct: Number(val),
          party: getParty(partyId)
        }))
        .filter((e) => e.pct > 0 && e.party)
        .sort((a, b) => b.pct - a.pct);

      const supportBarHtml = supportEntries
        .map(
          (e) =>
            `<span class="ig-support-seg" style="flex:${e.pct} 1 0%;background:${escapeHtml(e.party.color)}" title="${escapeHtml(pick(e.party, 'name'))}: ${e.pct}%"></span>`
        )
        .join('');

      const supportLegendHtml = supportEntries
        .map(
          (e) => `
          <li class="ig-support-chip">
            <span class="swatch" style="background:${escapeHtml(e.party.color)}"></span>
            <span>${escapeHtml(pick(e.party, 'shortName'))}</span>
            <strong>${e.pct}%</strong>
          </li>`
        )
        .join('');

      return `
        <article class="ig-card" style="--ig-color:${escapeHtml(g.color || 'var(--ink)')}">
          <div class="ig-card-head">
            <div class="ig-card-title-wrap">
              <span class="ig-color-crest" aria-hidden="true"></span>
              <h4 class="ig-card-name">${escapeHtml(pick(g, 'name'))}</h4>
            </div>
            <span class="ig-clout-pill">${escapeHtml(t('avgClout', { pct }))}</span>
          </div>

          <p class="ig-card-desc">${escapeHtml(pick(g, 'description'))}</p>

          ${traitsHtml}

          <div class="ig-allegiance-wrap">
            <div class="ig-section-label">${escapeHtml(t('partyAllegiance'))}</div>
            <div class="ig-support-bar" aria-hidden="true">${supportBarHtml}</div>
            <ul class="ig-support-chips">${supportLegendHtml}</ul>
          </div>
        </article>`;
    })
    .join('');
    const allIdeoList = $('allIdeologiesList');
const allIdeoCount = $('allIdeologiesCount');
if (allIdeoList) {
  const allIdeologies = getAllIdeologies();
  if (allIdeoCount) allIdeoCount.textContent = allIdeologies.length;
  allIdeoList.innerHTML = allIdeologies
    .map(
      (ideo) => `
        <button type="button" class="ig-ideology-btn" data-ideology-id="${escapeHtml(ideo.id)}">
          <span class="ig-trait-icon" aria-hidden="true">${escapeHtml(ideo.icon || '◆')}</span>
          <span class="ig-trait-title">${escapeHtml(pick(ideo, 'name'))}</span>
        </button>`
    )
    .join('');
}
  renderPopulationAlignmentCharts()
  renderRadicalsChart()
}

/* ---------------- PARLIAMENT PIE CHART ---------------- */

function getSliceTextColor(hexColor) {
  const hex = String(hexColor || '').replace('#', '').trim();
  if (hex.length !== 6) return '#FFFFFF';
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#18181B' : '#FFFFFF';
}

function getParliamentStandings() {
  const byParty = {};
  let totalSeats = 0;

  Object.entries(state.data?.states || {}).forEach(([id, region]) => {
    if (!isCountedRegion(id, region)) return;
    const top = getSortedResults(region).find((r) => !isUnvotableParty(r.party || getParty(r.partyId, region)));
    if (!top) return;

    const seats = Math.max(1, Number(region.seats) || 2);
    totalSeats += seats;

    if (!byParty[top.partyId]) {
      byParty[top.partyId] = {
        partyId: top.partyId,
        party: top.party || getParty(top.partyId),
        seats: 0,
        regions: []
      };
    }
    byParty[top.partyId].seats += seats;
    byParty[top.partyId].regions.push(pick(region, 'name'));
  });

  const standings = Object.values(byParty).sort(
    (a, b) => b.seats - a.seats || b.regions.length - a.regions.length
  );

  return {
    totalSeats,
    majority: totalSeats > 0 ? Math.floor(totalSeats / 2) + 1 : 0,
    standings
  };
}
/* ---------------- PARLIAMENT (HEMICYCLE + PIE) ---------------- */

function getContrastInk(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? '#18181B' : '#FFFFFF';
}

function getParliamentData() {

  const tally = new Map();
  let totalSeats = 0;

  for (const [id, region] of Object.entries(state.data?.states || {})) {
    if (!isCountedRegion(id, region)) continue;
    const top = getSortedResults(region).find(
      (r) => !isUnvotableParty(r.party || getParty(r.partyId, region))
    );
    if (!top) continue;

    const seats = Math.max(1, Number(region.seats) || 2);
    totalSeats += seats;

    let item = tally.get(top.partyId);
    if (!item) {
      const party = top.party || getParty(top.partyId);
      item = {
        partyId: top.partyId,
        name: party ? pick(party, 'name') : top.partyId,
        shortName: party ? pick(party, 'shortName') : '',
        color: party?.color || '#737373',
        seats: 0,
        regions: []
      };
      tally.set(top.partyId, item);
    }
    item.seats += seats;
    item.regions.push(pick(region, 'name'));
  }

  const standings = [...tally.values()]
    .sort((a, b) => b.seats - a.seats || b.regions.length - a.regions.length)
    .map((item) => ({
      ...item,
      pct: totalSeats ? ((item.seats / totalSeats) * 100).toFixed(1) : '0.0'
    }));

  return {
    totalSeats,
    majority: totalSeats > 0 ? Math.floor(totalSeats / 2) + 1 : 0,
    standings
  };
}

function buildHemicycleDots(totalSeats) {
  const rows = Math.max(3, Math.min(8, Math.round(Math.sqrt(totalSeats / 2.6))));
  const cx = 210;
  const cy = 208;
  const rInner = 78;
  const rOuter = 178;
  const step = rows > 1 ? (rOuter - rInner) / (rows - 1) : 0;

  const radii = Array.from({ length: rows }, (_, i) => rInner + i * step);
  const weightSum = radii.reduce((acc, r) => acc + r, 0);

  const exact = radii.map((r) => (totalSeats * r) / weightSum);
  const counts = exact.map(Math.floor);
  let rem = totalSeats - counts.reduce((a, b) => a + b, 0);

  exact
    .map((v, i) => ({ i, frac: v - counts[i] }))
    .sort((a, b) => b.frac - a.frac)
    .slice(0, rem)
    .forEach(({ i }) => { counts[i] += 1; });

  const dots = [];
  let minGap = step || 22;

  radii.forEach((r, rowIdx) => {
    const n = counts[rowIdx];
    if (!n) return;
    if (n > 1) minGap = Math.min(minGap, (Math.PI * r) / (n - 1));
    for (let i = 0; i < n; i++) {
      const angle = n === 1 ? Math.PI / 2 : Math.PI * (1 - i / (n - 1));
      dots.push({
        x: cx + r * Math.cos(angle),
        y: cy - r * Math.sin(angle),
        angle,
        r
      });
    }
  });

  dots.sort((a, b) => b.angle - a.angle || a.r - b.r);
  const dotR = Math.max(3.5, Math.min(7.6, minGap * 0.37));
  return { dots, dotR, cx, cy };
}

function bindParliamentEvents(card) {
  if (!card || card.dataset.bound) return;
  card.dataset.bound = '1';

  const tooltip = $('parliamentTooltip');
  let activeId = null;

  const highlight = (partyId) => {
    if (activeId === partyId) return;
    activeId = partyId;
    card.classList.toggle('has-highlight', Boolean(partyId));
    card.querySelectorAll('[data-party-id]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.partyId === partyId);
    });
  };

  card.addEventListener('pointerover', (e) => {
    const target = e.target.closest('[data-party-id]');
    const partyId = target?.dataset.partyId || null;
    highlight(partyId);

    if (!tooltip) return;
    const item = partyId && state.parliamentById?.get(partyId);
    if (item && e.target.closest('[data-has-tip]')) {
      tooltip.hidden = false;
      tooltip.innerHTML = `
        <span class="tip-name">${escapeHtml(item.name)}</span>
        <span class="tip-lead"><span class="swatch" style="background:${escapeHtml(item.color)}"></span>${escapeHtml(t('seatsShare', { seats: item.seats, pct: item.pct }))}</span>
      `;
    } else {
      tooltip.hidden = true;
    }
  });

  card.addEventListener('pointermove', (e) => {
    if (!tooltip || tooltip.hidden) return;
    const rect = card.getBoundingClientRect();
    const x = Math.min(rect.width - tooltip.offsetWidth - 10, e.clientX - rect.left + 14);
    tooltip.style.left = `${Math.max(10, x)}px`;
    tooltip.style.top = `${e.clientY - rect.top + 14}px`;
  });

  card.addEventListener('pointerleave', () => {
    highlight(null);
    if (tooltip) tooltip.hidden = true;
  });

  card.addEventListener('focusin', (e) => {
    const target = e.target.closest('[data-party-id]');
    highlight(target?.dataset.partyId || null);
  });

  card.addEventListener('focusout', (e) => {
    if (!card.contains(e.relatedTarget)) highlight(null);
  });
}

function renderParliament() {
  const card = $('parliamentCard');
  const hemiSvg = $('parliamentHemicycle');
  const pieSvg = $('parliamentPie');
  const list = $('parliamentList');
  const stats = $('parliamentStats');
  if (!card || !pieSvg || !list || !state.data?.parties) return;

  bindParliamentEvents(card);

  const { totalSeats, majority, standings } = getParliamentData();
  state.parliamentById = new Map(standings.map((s) => [s.partyId, s]));

  if (stats) {
    stats.innerHTML = totalSeats
      ? `<span class="parliament-stat-pill">${escapeHtml(t('totalSeats', { count: totalSeats }))}</span>
         <span class="parliament-stat-pill parliament-stat-pill--outline">${escapeHtml(t('majorityNeeded', { count: majority }))}</span>`
      : '';
  }

  if (!totalSeats || !standings.length) {
    if (hemiSvg) hemiSvg.innerHTML = '';
    pieSvg.innerHTML = '';
    list.innerHTML = '';
    return;
  }

  // 1. Hemicycle SVG (single string pass)
  if (hemiSvg) {
    const { dots, dotR, cx, cy } = buildHemicycleDots(totalSeats);
    const expanded = standings.flatMap((s) => Array(s.seats).fill(s));
    const circles = dots
      .map((pt, idx) => {
        const s = expanded[idx];
        if (!s) return '';
        return `<circle class="hemicycle-seat" cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${dotR.toFixed(1)}" fill="${escapeHtml(s.color)}" data-party-id="${escapeHtml(s.partyId)}" data-has-tip="1" />`;
      })
      .join('');

    hemiSvg.innerHTML = `${circles}<text class="hemicycle-total" x="${cx}" y="${cy - 2}">${totalSeats}</text>`;
  }

  // 2. Pie Chart SVG (single string pass)
  const cx = 160;
  const cy = 160;
  const r = 142;
  const pop = 9;
  let angle = -Math.PI / 2;

  pieSvg.innerHTML = standings
    .map((s) => {
      const frac = s.seats / totalSeats;
      const sweep = frac * Math.PI * 2;
      const end = angle + sweep;
      const mid = angle + sweep / 2;
      const pid = escapeHtml(s.partyId);
      const color = escapeHtml(s.color);
      const label = `${escapeHtml(s.name)}: ${escapeHtml(t('seatsShare', { seats: s.seats, pct: s.pct }))}`;

      let shapeHtml;
      let styleAttr = '';
      if (frac >= 0.9999) {
        shapeHtml = `<circle class="pie-slice-shape" cx="${cx}" cy="${cy}" r="${r}" fill="${color}" />`;
      } else {
        const dx = (Math.cos(mid) * pop).toFixed(2);
        const dy = (Math.sin(mid) * pop).toFixed(2);
        styleAttr = ` style="--dx:${dx}px;--dy:${dy}px"`;
        const x1 = (cx + r * Math.cos(angle)).toFixed(2);
        const y1 = (cy + r * Math.sin(angle)).toFixed(2);
        const x2 = (cx + r * Math.cos(end)).toFixed(2);
        const y2 = (cy + r * Math.sin(end)).toFixed(2);
        const large = sweep > Math.PI ? 1 : 0;
        shapeHtml = `<path class="pie-slice-shape" d="M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z" fill="${color}" />`;
      }

      let textHtml = '';
      if (frac >= 0.06) {
        const lr = frac >= 0.9999 ? 0 : r * 0.64;
        const lx = (cx + lr * Math.cos(mid)).toFixed(1);
        const ly = (cy + lr * Math.sin(mid)).toFixed(1);
        textHtml = `<text class="pie-slice-label" x="${lx}" y="${ly}" fill="${getContrastInk(s.color)}">${Math.round(frac * 100)}%</text>`;
      }

      angle = end;
      return `<g class="pie-slice" tabindex="0" role="button" aria-label="${label}" data-party-id="${pid}" data-has-tip="1"${styleAttr}>${shapeHtml}${textHtml}</g>`;
    })
    .join('');

  // 3. Party Breakdown List
  list.innerHTML = standings
    .map(
      (s) => `
      <li class="parliament-row" tabindex="0" data-party-id="${escapeHtml(s.partyId)}">
        <div class="parliament-row-head">
          <span class="bar-name">
            <span class="swatch" style="background:${escapeHtml(s.color)}"></span>
            <span>${escapeHtml(s.name)}</span>
            ${s.shortName ? `<span class="bar-short">${escapeHtml(s.shortName)}</span>` : ''}
          </span>
          <span class="parliament-row-seats">${s.seats} <small>(${s.pct}% · ${escapeHtml(t('regionsWonCount', { count: s.regions.length }))})</small></span>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${s.pct}%;background:${escapeHtml(s.color)}"></div>
        </div>
        <p class="parliament-row-regions">${escapeHtml(s.regions.join(', '))}</p>
      </li>`
    )
    .join('');
}



/* ---------------- INTERACTIVE MAP ---------------- */

function initMap() {
  const paths = document.querySelectorAll('#stateShapes .state');
  const labelsGroup = $('mapLabels');
  const tooltip = $('mapTooltip');
  const hoverOutline = $('outlineHover');

  document.querySelectorAll('#stateShapes .state-hatch-overlay').forEach((el) => el.remove());
  if (labelsGroup) labelsGroup.innerHTML = '';

  paths.forEach((path) => {
    const stateId = resolveStateId(path.id);
    const region = stateId ? state.data.states[stateId] : null;
    const isNonVoting = isNonVotingRegion(region);
    const results = getSortedResults(region);
    const votableResults = results.filter(
      (r) => !isUnvotableParty(r.party || getParty(r.partyId, region))
    );

    const hasVotes = region && votableResults.length > 0;

    if (!region || (!hasVotes && !isNonVoting)) {
      path.style.fill = '#DEDBD2';
      path.classList.add('state--no-data');
      path.setAttribute('aria-disabled', 'true');
      return;
    }

    path.classList.remove('state--no-data', 'state--non-voting');
    path.removeAttribute('aria-disabled');
    path.style.pointerEvents = 'auto';

    const winner = votableResults[0]?.party;
    const nvMeta = isNonVoting ? getNonVotingMeta(region) : null;
    const regionName = pick(region, 'name');
    const winnerShort = winner ? pick(winner, 'shortName') : '';

    path.style.fill = winner?.color || '#DEDBD2';

    if (isNonVoting) {
      path.classList.add('state--non-voting');
      const overlay = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      overlay.setAttribute('d', path.getAttribute('d') || '');
      overlay.setAttribute('class', 'state-hatch-overlay');
      overlay.style.fill = `url(#${nvMeta.patternId})`;
      overlay.style.pointerEvents = 'none';
      path.after(overlay);
    }

    path.setAttribute('tabindex', '0');
    path.setAttribute('role', 'button');
    path.setAttribute(
      'aria-label',
      isNonVoting
        ? `${regionName}: ${nvMeta.label}`
        : `${regionName}: ${winner ? t('leadsWith', { party: winnerShort, pct: votableResults[0].pct }) : 'No data'}`
    );

    path.onpointerenter = () => {
      if (hoverOutline) {
        hoverOutline.setAttribute('d', path.getAttribute('d') || '');
        hoverOutline.classList.add('is-visible');
      }
      if (tooltip) {
        tooltip.hidden = false;
        tooltip.innerHTML = isNonVoting
          ? `<span class="tip-name">${escapeHtml(regionName)}</span>
             <span class="tip-lead"><span class="swatch" style="background:${nvMeta.swatch}"></span>${escapeHtml(nvMeta.label)}</span>
             <span class="tip-hint">${escapeHtml(t('clickForDetails'))}</span>`
          : winner
            ? `<span class="tip-name">${escapeHtml(regionName)}</span>
               <span class="tip-lead"><span class="swatch" style="background:${escapeHtml(winner.color)}"></span>${escapeHtml(winnerShort)} · ${votableResults[0].pct}%</span>
               <span class="tip-hint">${escapeHtml(t('clickForProfile'))}</span>`
            : `<span class="tip-name">${escapeHtml(regionName)}</span>`;
      }
    };

    path.addEventListener('pointermove', (e) => {
      if (!tooltip || tooltip.hidden) return;
      const stage = path.closest('.map-stage') || path.closest('.map-card');
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      tooltip.style.left = `${e.clientX - rect.left + 14}px`;
      tooltip.style.top = `${e.clientY - rect.top + 14}px`;
    });

    path.addEventListener('pointerleave', () => {
      if (hoverOutline) {
        hoverOutline.classList.remove('is-visible');
        hoverOutline.setAttribute('d', '');
      }
      if (tooltip) tooltip.hidden = true;
    });

    path.addEventListener('click', () => selectState(stateId));
    path.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectState(stateId);
      }
    });
  });
  renderOccupationOutlines();
  const noDataFill = state.theme === 'dark' ? '#2B211A' : '#DEDBD2';
  // use noDataFill in place of '#DEDBD2'
}

function renderOccupationOutlines() {
  const container = $('occupationOutlines');
  const svg = container?.closest('svg');
  const defs = svg?.querySelector('defs');
  if (!container || !defs) return;

  container.innerHTML = '';
  defs.querySelectorAll('.occupation-mask, .occupation-filter').forEach((el) => el.remove());

  const groups = {};
  document.querySelectorAll('#stateShapes .state').forEach((path) => {
    const stateId = resolveStateId(path.id);
    const region = stateId ? state.data.states[stateId] : null;
    if (!isNonVotingRegion(region)) return;

    const key = String(region.nonVotingType || 'independent').toLowerCase();
    const meta = NON_VOTING_TYPES[key] || NON_VOTING_TYPES.independent;
    groups[key] = groups[key] || { meta, paths: [] };
    groups[key].paths.push(path);
  });

  const GAP_PX = 4;
  const THICKNESS_PX = 26;

  Object.entries(groups).forEach(([key, { meta, paths }]) => {
    const outerFilterId = `occ-erode-outer-${key}`;
    const innerFilterId = `occ-erode-inner-${key}`;
    const maskId = `occ-mask-${key}`;

    const fOuter = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    fOuter.setAttribute('id', outerFilterId);
    fOuter.setAttribute('class', 'occupation-filter');
    const mOuter = document.createElementNS('http://www.w3.org/2000/svg', 'feMorphology');
    mOuter.setAttribute('operator', 'erode');
    mOuter.setAttribute('radius', String(GAP_PX));
    fOuter.appendChild(mOuter);
    defs.appendChild(fOuter);

    const fInner = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    fInner.setAttribute('id', innerFilterId);
    fInner.setAttribute('class', 'occupation-filter');
    const mInner = document.createElementNS('http://www.w3.org/2000/svg', 'feMorphology');
    mInner.setAttribute('operator', 'erode');
    mInner.setAttribute('radius', String(GAP_PX + THICKNESS_PX));
    fInner.appendChild(mInner);
    defs.appendChild(fInner);

    const mask = document.createElementNS('http://www.w3.org/2000/svg', 'mask');
    mask.setAttribute('id', maskId);
    mask.setAttribute('class', 'occupation-mask');

    const whiteUnion = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    whiteUnion.setAttribute('filter', `url(#${outerFilterId})`);
    paths.forEach((p) => {
      const wp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      wp.setAttribute('d', p.getAttribute('d') || '');
      wp.setAttribute('fill', '#fff');
      wp.setAttribute('stroke', '#fff');
      wp.setAttribute('stroke-width', '6');
      whiteUnion.appendChild(wp);
    });
    mask.appendChild(whiteUnion);

    const blackHole = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    blackHole.setAttribute('filter', `url(#${innerFilterId})`);
    paths.forEach((p) => {
      const bp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      bp.setAttribute('d', p.getAttribute('d') || '');
      bp.setAttribute('fill', '#000');
      bp.setAttribute('stroke', '#000');
      bp.setAttribute('stroke-width', '6');
      blackHole.appendChild(bp);
    });
    mask.appendChild(blackHole);

    defs.appendChild(mask);

    const groupEl = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    groupEl.setAttribute('mask', `url(#${maskId})`);

    paths.forEach((p) => {
      const fill = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      fill.setAttribute('d', p.getAttribute('d') || '');
      fill.setAttribute('fill', meta.stroke);
      groupEl.appendChild(fill);
    });

    container.appendChild(groupEl);
  });
}

function renderLegend() {
  const legend = $('mapLegend');
  if (!legend || !state.data?.parties) return;

  const votingStates = Object.entries(state.data.states || {})
    .filter(([id, s]) => isCountedRegion(id, s))
    .map(([, s]) => s);
  const totalVoting = votingStates.length;

  const winCounts = {};
  votingStates.forEach((s) => {
    const top = getSortedResults(s).find(
      (r) => !isUnvotableParty(r.party || getParty(r.partyId, s))
    );
    if (top) {
      winCounts[top.partyId] = (winCounts[top.partyId] || 0) + 1;
    }
  });

  legend.innerHTML = getVotableParties()
    .filter((p) => !p.nonVoting)
    .map((p) => {
      const count = winCounts[p.id] || 0;
      const statesLabel = t('ofStates', { count, total: totalVoting });
      return `
        <li class="legend-item">
          <span class="swatch" style="background:${escapeHtml(p.color)}"></span>
          <div>
            <strong>${escapeHtml(pick(p, 'shortName'))} · ${escapeHtml(statesLabel)}</strong>
            <span>${escapeHtml(pick(p, 'name'))}</span>
          </div>
        </li>`;
    })
    .join('');
}

function renderStateChips() {
  const chipsList = $('stateChips');
  if (!chipsList || !state.data?.states) return;

  const listedStates = Object.entries(state.data.states).filter(([id, s]) => {
    if (!s) return false;
    if (id === 'Aral' || id === 'Aral_Sea' || id === 'AralSea' || s.name === 'Aral Sea') {
      return false;
    }
    return true;
  });

  chipsList.innerHTML = listedStates
    .map(([id, s]) => {
      const active = state.selectedStateId === id;
      return `
        <li>
          <button type="button" class="chip" data-state-chip="${escapeHtml(id)}" aria-pressed="${active}">
            ${escapeHtml(pick(s, 'name'))}
          </button>
        </li>`;
    })
    .join('');

  chipsList.querySelectorAll('[data-state-chip]').forEach((btn) => {
    btn.addEventListener('click', () => selectState(btn.dataset.stateChip));
  });
}

function selectState(stateId) {
  const region = state.data?.states?.[stateId];
  if (!region) return;

  state.selectedStateId = stateId;

  const selectedOutline = $('outlineSelected');
  const path = getPathForStateId(stateId);
  if (selectedOutline) {
    if (path) {
      selectedOutline.setAttribute('d', path.getAttribute('d') || '');
      selectedOutline.classList.add('is-visible');
    } else {
      selectedOutline.classList.remove('is-visible');
      selectedOutline.setAttribute('d', '');
    }
  }

  document.querySelectorAll('[data-state-chip]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.stateChip === stateId));
  });

  renderStateDetails(region);
}

const NON_VOTING_TYPES = {
  independent: {
    patternId: 'nonVotingHatch-independent',
    swatch: '#B8B4A8',
    stroke: '#8C887C',
    labelKey: 'nonVotingTerritory'
  },
  whites: {
    patternId: 'nonVotingHatch-whites',
    swatch: '#8EC49E',
    stroke: '#4E8F63',
    labelKey: 'occupiedByWhites'
  },
  reds: {
    patternId: 'nonVotingHatch-reds',
    swatch: '#DF8E8E',
    stroke: '#B84B4B',
    labelKey: 'occupiedByReds'
  },
  alash: {
    patternId: 'nonVotingHatch-alash',
    swatch: '#E5A86E',
    stroke: '#C47733',
    labelKey: 'occupiedByAlash'
  }
};

function getNonVotingMeta(region) {
  const key = String(region?.nonVotingType || 'independent').toLowerCase();
  const base = NON_VOTING_TYPES[key] || NON_VOTING_TYPES.independent;
  return {
    ...base,
    label: t(base.labelKey)
  };
}

function renderStateDetails(region) {
  const details = $('stateDetails');
  if (!details) return;

  const panel = details.closest('.state-panel');
  const isNonVoting = isNonVotingRegion(region);
  const nvMeta = isNonVoting ? getNonVotingMeta(region) : null;
  const results = getSortedResults(region).filter(
    (r) => !isUnvotableParty(r.party || getParty(r.partyId, region))
  );
  const leader = results[0];
  const runnerUp = results[1];
  const accent = isNonVoting ? 'var(--muted)' : leader?.party?.color || 'var(--ink)';
  const leadMargin =
    leader && runnerUp ? (leader.pct - runnerUp.pct).toFixed(1) : null;

  if (panel) panel.style.setProperty('--accent', accent);

  const barsHtml = results
    .map((r) => {
      const color = r.party?.color || 'var(--ink)';
      const fullName = r.party ? pick(r.party, 'name') : r.partyId;
      const shortName = r.party ? pick(r.party, 'shortName') : '';
      return `
        <li class="bar-row">
          <div class="bar-head">
            <span class="bar-name">
              <span class="swatch" style="background:${escapeHtml(color)}"></span>
              <span>${escapeHtml(fullName)}</span>
              ${shortName ? `<span class="bar-short">${escapeHtml(shortName)}</span>` : ''}
            </span>
            <span class="bar-pct">${r.pct.toFixed(1)}%</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" data-target-width="${Math.min(100, r.pct)}%" style="width:0%;background:${escapeHtml(color)}"></div>
          </div>
        </li>`;
    })
    .join('');

  const igMap = new Map((state.data?.interestGroups || []).map((g) => [g.id, g]));
  const stateIgEntries = Object.entries(region.interestGroups || {})
    .map(([gid, share]) => ({
      gid,
      share: Number(share),
      group: igMap.get(gid)
    }))
    .filter((item) => item.share > 0 && item.group)
    .sort((a, b) => b.share - a.share);

  const igHtml = stateIgEntries.length
    ? `<h4 class="sub-head">${escapeHtml(t('socialComposition'))}</h4>
       <div class="state-ig-block">
         <div class="state-ig-bar" role="img" aria-label="${escapeHtml(t('socialComposition'))}">
           ${stateIgEntries
      .map(({ group, share }) => {
        const headcount = region.population
          ? Math.round((Number(region.population) * share) / 100)
          : null;
        const tip = `${pick(group, 'name')}: ${share}%${headcount !== null ? ` (${formatNumber(headcount)})` : ''
          }`;
        return `<span class="state-ig-seg" style="flex:${share} 1 0%;background:${escapeHtml(group.color || 'var(--ink)')}" title="${escapeHtml(tip)}"></span>`;
      })
      .join('')}
         </div>
         <ul class="state-ig-legend">
           ${stateIgEntries
      .map(({ group, share }) => {
        const headcount = region.population
          ? Math.round((Number(region.population) * share) / 100)
          : null;
        return `
                 <li class="state-ig-legend-item">
                   <span class="swatch" style="background:${escapeHtml(group.color || 'var(--ink)')}"></span>
                   <span class="state-ig-legend-name">${escapeHtml(pick(group, 'name'))}</span>
                   <span class="state-ig-legend-val">${share}%${headcount !== null ? ` <small>(${formatNumber(headcount)})</small>` : ''}</span>
                 </li>`;
      })
      .join('')}
         </ul>
       </div>`
    : '';

  const localizedFacts = pick(region, 'facts');
  const factsList = Array.isArray(localizedFacts) ? localizedFacts : (region.facts || []);
  const factsHtml = factsList
    .map((fact) => `<li>${escapeHtml(fact)}</li>`)
    .join('');

  const leaderShort = leader?.party ? pick(leader.party, 'shortName') : '';
  const leadText =
    leadMargin !== null
      ? t('leadsBy', { party: leaderShort, margin: leadMargin })
      : t('leadsWith', { party: leaderShort, pct: leader?.pct ?? 0 });

  const reasonText = pick(region, 'reason') || t('noReasonSpecified');

  details.innerHTML = `
    <h3 class="panel-title">${escapeHtml(pick(region, 'name'))}</h3>
    ${isNonVoting
      ? `<div class="lead-badge lead-badge--non-voting">
        <div class="non-voting-head">
          <span class="swatch" style="background:${nvMeta.swatch}"></span>
          <strong>${escapeHtml(nvMeta.label)}</strong>
        </div>
        <p class="non-voting-text">
          ${escapeHtml(t('nonVotingReasonPrefix'))} ${escapeHtml(reasonText)}
        </p>
      </div>`
      : leader?.party
        ? `<p class="lead-badge">
              <span class="swatch" style="background:${escapeHtml(accent)}"></span>
              <span>${escapeHtml(leadText)}</span>
            </p>`
        : ''
    }

    <dl class="stat-grid">
      <div class="stat">
        <dt>${escapeHtml(t('capital'))}</dt>
        <dd>${escapeHtml(pick(region, 'capital') || '—')}</dd>
      </div>
      <div class="stat">
        <dt>${escapeHtml(t('population'))}</dt>
        <dd>${region.population ? formatNumber(region.population) : '—'}</dd>
      </div>
    </dl>

    ${barsHtml
      ? `<h4 class="sub-head">${escapeHtml(isNonVoting ? t('partyPopularity') : t('voteShare'))}</h4>
           <ul class="bars">${barsHtml}</ul>`
      : ''
    }

    ${igHtml}

    ${factsHtml
      ? `<h4 class="sub-head">${escapeHtml(t('keyFacts'))}</h4>
           <ul class="facts">${factsHtml}</ul>`
      : ''
    }
  `;

  requestAnimationFrame(() => {
    details.querySelectorAll('.bar-fill').forEach((bar) => {
      bar.style.width = bar.dataset.targetWidth;
    });
  });
}


/* ---------------- POLITICAL PARTIES ---------------- */

function renderParties() {
  const representedGrid = $('representedPartyGrid');
  const unrepresentedGrid = $('unrepresentedPartyGrid');
  if (!representedGrid || !unrepresentedGrid || !state.data?.parties) return;

  const voterBaseMap = {};
  (state.data.interestGroups || []).forEach((g) => {
    Object.entries(g.support || {}).forEach(([partyId, pct]) => {
      const val = Number(pct);
      if (val <= 0) return;
      voterBaseMap[partyId] = voterBaseMap[partyId] || [];
      voterBaseMap[partyId].push({ group: g, pct: val });
    });
  });
  Object.values(voterBaseMap).forEach((arr) => arr.sort((a, b) => b.pct - a.pct));

  const statesLedMap = {};
  Object.entries(state.data.states || {}).forEach(([id, s]) => {
    if (!isCountedRegion(id, s)) return;
    const topVotable = getSortedResults(s).find(
      (r) => !isUnvotableParty(r.party || getParty(r.partyId, s))
    );
    if (topVotable) {
      const pid = topVotable.partyId;
      statesLedMap[pid] = statesLedMap[pid] || [];
      statesLedMap[pid].push(pick(s, 'name'));
    }
  });

  const renderCard = (p) => {
    const led = statesLedMap[p.id] || [];
    const ideology = pick(p, 'ideology');
    const ideologyObjs = getPartyIdeologyIds(p)
      .map((id) => getIdeology(id))
      .filter(Boolean);

    const ideologyHtml = ideologyObjs.length
      ? `<div class="ig-ideology-pills">
           ${ideologyObjs
        .map(
          (ideo) => `
                 <button type="button" class="ig-ideology-btn" data-ideology-id="${escapeHtml(ideo.id)}">
                   <span class="ig-trait-icon" aria-hidden="true">${escapeHtml(ideo.icon || '◆')}</span>
                   <span class="ig-trait-title">${escapeHtml(pick(ideo, 'name'))}</span>
                 </button>`
        )
        .join('')}
         </div>`
      : ideology
        ? `<span class="ideology-tag">${escapeHtml(ideology)}</span>`
        : '';
    const stronghold = pick(p, 'stronghold');
    const strongholdText =
      led.length > 0
        ? `${escapeHtml(t('leadsIn'))} <strong>${escapeHtml(led.join(', '))}</strong>`
        : escapeHtml(stronghold || t('noStatePlurality'));

    const baseGroups = voterBaseMap[p.id] || [];
    const voterBaseHtml = baseGroups.length
      ? `<div class="party-voter-base">
           <span class="party-vb-label">${escapeHtml(t('voterBase'))}</span>
           <ul class="party-vb-list">
             ${baseGroups
        .map(
          ({ group, pct }) => `
                 <li class="party-vb-pill">
                   <span class="swatch" style="width:9px;height:9px;background:${escapeHtml(group.color || 'var(--ink)')}"></span>
                   <span>${escapeHtml(pick(group, 'name'))}</span>
                   <strong>${pct}%</strong>
                 </li>`
        )
        .join('')}
           </ul>
         </div>`
      : '';

    return `
      <article class="party-card" style="--accent:${escapeHtml(p.color)}">
        <div class="party-top">
          <span class="party-badge">${escapeHtml(pick(p, 'shortName'))}</span>
          ${ideologyHtml}
        </div>
        <h3 class="party-name">${escapeHtml(pick(p, 'name'))}</h3>
        <p class="party-leader"><span class="label">${escapeHtml(t('leader'))}</span>${escapeHtml(pick(p, 'leader') || '—')}</p>
        <p class="party-desc">${escapeHtml(pick(p, 'description') || '')}</p>
        ${voterBaseHtml}
        <div class="party-foot">${strongholdText}</div>
      </article>`;
  };

  const votableParties = getVotableParties();
  const isUnrepresented = (p) =>
    Boolean(
      isUnvotableParty(p) ||
      p.unrepresented ||
      (p.nonVoting && !(statesLedMap[p.id]?.length > 0))
    );
  const represented = state.data.parties.filter((p) => !isUnrepresented(p));
  const unrepresented = state.data.parties.filter((p) => isUnrepresented(p));

  representedGrid.innerHTML = represented.map(renderCard).join('');
  unrepresentedGrid.innerHTML = unrepresented.map(renderCard).join('');
}

function showIdeologyHoverCard(ideologyId, anchorEl) {
  const card = $('ideologyHoverCard');
  const iconEl = $('ideologyHoverIcon');
  const titleEl = $('ideologyHoverTitle');
  const hintEl = $('ideologyHoverHint');
  const ideology = getIdeology(ideologyId);
  if (!card || !anchorEl || !ideology) return;

  if (iconEl) iconEl.textContent = ideology.icon || '◆';
  if (titleEl) titleEl.textContent = pick(ideology, 'name');
  if (hintEl) hintEl.textContent = t('clickForMoreInfo');

  card.hidden = false;

  // Position centered above the hovered pill (or below if near the top edge)
  const rect = anchorEl.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const gap = 8;

  let left = rect.left + rect.width / 2 - cardRect.width / 2;
  left = Math.max(12, Math.min(left, window.innerWidth - cardRect.width - 12));

  let top = rect.top - cardRect.height - gap;
  if (top < 12) {
    top = rect.bottom + gap;
  }

  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(top)}px`;
}

function hideIdeologyHoverCard() {
  const card = $('ideologyHoverCard');
  if (card && !card.hidden) {
    card.hidden = true;
  }
}

/* ---------------- NEWS & MODAL ---------------- */

function pickRandomNews(count = 4) {
  const all = [...(state.data?.news || [])];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, count);
}

function renderNewsCard(item, idx, isLead = false) {
  const party = item.partyId ? getParty(item.partyId) : null;
  const catLabel = party ? pick(party, 'shortName') : (pick(item, 'category') || t('dispatch'));
  const metaParts = [pick(item, 'date'), pick(item, 'readTime')].filter(Boolean).map(escapeHtml);
  const summaryText = pick(item, 'summary') || pick(item, 'dek') || '';

  return `
    <article class="news-card${isLead ? ' news-card--lead' : ''}">
      <p class="kicker">
        <span class="kicker-cat"${party ? ` style="color:${escapeHtml(party.color)}"` : ''}>${escapeHtml(catLabel)}</span>
        ${metaParts.length ? `<span>· ${metaParts.join(' · ')}</span>` : ''}
      </p>
      <h3 class="news-title">
        <button type="button" class="news-open" data-news-index="${idx}">${escapeHtml(pick(item, 'title'))}</button>
      </h3>
      <p class="news-summary">${escapeHtml(summaryText)}</p>
      <span class="news-more" aria-hidden="true">${escapeHtml(t('readDispatch'))}</span>
    </article>`;
}

function renderNews(announce = false, reshuffle = true) {
  const grid = $('newsGrid');
  const shuffleBtn = $('shuffleNews');
  if (!grid || !state.data?.news) return;

  if (announce) {
    grid.classList.add('is-swapping');
    if (shuffleBtn) shuffleBtn.classList.add('is-spinning');
  }

  setTimeout(() => {
    if (reshuffle || !state.displayedNews.length) {
      state.displayedNews = pickRandomNews(4);
    }
    const [lead, ...rest] = state.displayedNews;

    grid.innerHTML =
      (lead ? renderNewsCard(lead, 0, true) : '') +
      (rest.length
        ? `<div class="news-secondary">${rest.map((item, i) => renderNewsCard(item, i + 1, false)).join('')}</div>`
        : '');

    grid.querySelectorAll('[data-news-index]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const article = state.displayedNews[Number(btn.dataset.newsIndex)];
        if (article) openArticleModal(article);
      });
    });

    grid.classList.remove('is-swapping');
    if (shuffleBtn) shuffleBtn.classList.remove('is-spinning');

    if (announce && $('newsStatus')) {
      $('newsStatus').textContent = t('newsLoadedStatus');
    }
  }, announce ? 180 : 0);
}

function openArticleModal(article) {

  const modal = $('articleModal');
  if (!modal) return;

  if ($('modalMeta')) {
    $('modalMeta').textContent = [
      pick(article, 'category'),
      pick(article, 'date'),
      pick(article, 'readTime')
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if ($('modalTitle')) $('modalTitle').textContent = pick(article, 'title') || '';
  if ($('modalDek')) $('modalDek').textContent = pick(article, 'summary') || pick(article, 'dek') || '';

  if ($('modalBody')) {
    const rawBody = pick(article, 'body') || pick(article, 'content') || pick(article, 'summary') || '';
    const paragraphs = Array.isArray(rawBody)
      ? rawBody
      : String(rawBody).split(/\n\n+/);
    $('modalBody').innerHTML = paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
  }

  document.documentElement.classList.add('modal-open');
  if (typeof modal.showModal === 'function') {
    modal.showModal();
  } else {
    modal.setAttribute('open', '');
  }
}

function closeArticleModal() {
  const modal = $('articleModal');
  if (!modal) return;
  document.documentElement.classList.remove('modal-open');
  if (typeof modal.close === 'function') {
    modal.close();
  } else {
    modal.removeAttribute('open');
  }
}

/* ---------------- READER COMMENTS ---------------- */

function renderComments() {
  const img = $('liveFeedPhoto');
  if (!img) return;

  const sources = (state.data?.feedPictures || [])
    .map((src) => String(src || '').trim())
    .filter(Boolean);

  if (!sources.length) {
    img.hidden = true;
    return;
  }

  img.src = sources[Math.floor(Math.random() * sources.length)];
  img.hidden = false;
  img.onerror = () => {
    img.hidden = true;
  };
}
/* ---------------- BOOTSTRAP ---------------- */

async function init() {

  try {
    const response = await fetch('data.json');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} while loading data.json`);
    }
    state.data = await response.json();

    initThemeSwitch();
    initLanguageSwitch();

    const pieEl = $('popAlignmentPie');
    const legendEl = $('popAlignmentLegend');
    const clearAlignBtn = $('clearAlignmentFilterBtn');

    const lawsGrid = $('lawsGrid');
    if (lawsGrid) {
      lawsGrid.addEventListener('click', (e) => {
        const slot = e.target.closest('[data-open-law-cat]');
        if (!slot) return;
        openLawCategoryModal(slot.dataset.openLawCat);
      });
    }

    const lawModal = $('lawInspectorModal');
    if (lawModal) {
      lawModal.addEventListener('click', (e) => {
        if (e.target === lawModal) {
          closeLawCategoryModal();
          return;
        }
        const enactBtn = e.target.closest('[data-enact-cat][data-enact-law]');
        if (enactBtn && state.isLawAdmin) {
          setActiveLaw(enactBtn.dataset.enactCat, enactBtn.dataset.enactLaw);
        }
      });
    }

    if ($('lawInspectorModalClose')) {
      $('lawInspectorModalClose').addEventListener('click', closeLawCategoryModal);
    }

    const resetLawsBtn = $('resetLawsBtn');
    if (resetLawsBtn) {
      resetLawsBtn.addEventListener('click', () => {
        if (state.isLawAdmin) resetActiveLaws();
      });
    }

    if (legendEl) {
      legendEl.addEventListener('click', (e) => {
        const item = e.target.closest('[data-align-party]');
        if (!item) return;
        const pid = item.dataset.alignParty;
        state.selectedAlignmentPartyId = state.selectedAlignmentPartyId === pid ? null : pid;
        renderPopulationAlignmentCharts();
      });

      legendEl.addEventListener('mouseover', (e) => {
        const item = e.target.closest('[data-align-party]');
        if (item) renderPopulationAlignmentCharts(item.dataset.alignParty);
      });

      legendEl.addEventListener('mouseleave', () => {
        renderPopulationAlignmentCharts();
      });
    }

    if (pieEl) {
      pieEl.addEventListener('click', () => {
        state.selectedAlignmentPartyId =
          state.selectedAlignmentPartyId === 'apolitical' ? null : 'apolitical';
        renderPopulationAlignmentCharts();
      });
    }

    if (clearAlignBtn) {
      clearAlignBtn.addEventListener('click', () => {
        state.selectedAlignmentPartyId = null;
        renderPopulationAlignmentCharts();
      });
    }

    if ($('shuffleNews')) {
      $('shuffleNews').addEventListener('click', () => renderNews(true, true));
    }
    if ($('modalClose')) {
      $('modalClose').addEventListener('click', closeArticleModal);
    }
    if ($('modalDone')) {
      $('modalDone').addEventListener('click', closeArticleModal);
    }
    if ($('articleModal')) {
      $('articleModal').addEventListener('click', (e) => {
        if (e.target === $('articleModal')) closeArticleModal();
      });
      $('articleModal').addEventListener('close', () => {
        document.documentElement.classList.remove('modal-open');
      });
    }

    // --- Ideology Modal, Hover Card & Keyboard Events ---
    const scopeSwitch = $('cloutScopeSwitch');
    if (scopeSwitch) {
      scopeSwitch.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-clout-scope]');
        if (!btn) return;
        const nextScope = btn.dataset.cloutScope;
        if (nextScope && nextScope !== state.cloutScope) {
          state.cloutScope = nextScope;
          renderInterestGroups();
        }
      });
    }

    const bindIdeologyTriggers = (container) => {
      if (!container) return;

      container.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-ideology-id]');
        if (btn) openIdeologyModal(btn.dataset.ideologyId);
      });

      container.addEventListener('mouseover', (e) => {
        const btn = e.target.closest('[data-ideology-id]');
        if (!btn || btn.contains(e.relatedTarget)) return;
        showIdeologyHoverCard(btn.dataset.ideologyId, btn);
      });

      container.addEventListener('mouseout', (e) => {
        const btn = e.target.closest('[data-ideology-id]');
        if (!btn || btn.contains(e.relatedTarget)) return;
        hideIdeologyHoverCard();
      });

      container.addEventListener('focusin', (e) => {
        const btn = e.target.closest('[data-ideology-id]');
        if (btn) showIdeologyHoverCard(btn.dataset.ideologyId, btn);
      });

      container.addEventListener('focusout', (e) => {
        const btn = e.target.closest('[data-ideology-id]');
        if (btn && !btn.contains(e.relatedTarget)) hideIdeologyHoverCard();
      });
    };

    bindIdeologyTriggers($('interestGroupsGrid'));
    bindIdeologyTriggers($('representedPartyGrid'));
    bindIdeologyTriggers($('unrepresentedPartyGrid'));
    bindIdeologyTriggers($('allIdeologiesList'));

    window.addEventListener('scroll', hideIdeologyHoverCard, { passive: true });

    if ($('ideologyModalClose')) {
      $('ideologyModalClose').addEventListener('click', closeIdeologyModal);
    }
    if ($('ideologyModal')) {
      $('ideologyModal').addEventListener('click', (e) => {
        if (e.target === $('ideologyModal')) closeIdeologyModal();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeIdeologyModal();
        closeLawCategoryModal();
      }
    });

    const ideologyModalBody = $('ideologyModalBody');
    if (ideologyModalBody) {
      ideologyModalBody.addEventListener('mouseover', (e) => {
        const term = e.target.closest('[data-law-id]');
        if (!term || term.contains(e.relatedTarget)) return;
        showLawHoverCard(term.dataset.lawId, term);
      });

      ideologyModalBody.addEventListener('mouseout', (e) => {
        const term = e.target.closest('[data-law-id]');
        if (!term || term.contains(e.relatedTarget)) return;
        hideLawHoverCard();
      });

      ideologyModalBody.addEventListener('focusin', (e) => {
        const term = e.target.closest('[data-law-id]');
        if (term) showLawHoverCard(term.dataset.lawId, term);
      });

      ideologyModalBody.addEventListener('focusout', (e) => {
        const term = e.target.closest('[data-law-id]');
        if (term && !term.contains(e.relatedTarget)) hideLawHoverCard();
      });
    }

    window.addEventListener('scroll', () => {
      hideIdeologyHoverCard();
      hideLawHoverCard();
    }, { passive: true });

    if ($('ideologyModalClose')) {
      $('ideologyModalClose').addEventListener('click', closeIdeologyModal);
    }
    if ($('ideologyModal')) {
      $('ideologyModal').addEventListener('click', (e) => {
        if (e.target === $('ideologyModal')) closeIdeologyModal();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeIdeologyModal();
    });
  } catch (err) {
    console.error('Failed to initialize app:', err);
    const errBox = $('loadError');
    if (errBox) {
      errBox.hidden = false;
      errBox.innerHTML = `<strong>Unable to load election data:</strong> ${escapeHtml(err.message)}. Make sure you are serving this folder over HTTP rather than opening <code>index.html</code> directly via <code>file://</code>.`;
    }
  }
const radicalsLegend = $('radicalsLegend');
const radicalsPie = $('radicalsPie');
const clearRadicalsBtn = $('clearRadicalsFilterBtn');

if (radicalsLegend) {
  radicalsLegend.addEventListener('click', (e) => {
    const item = e.target.closest('[data-radical-status]');
    if (!item) return;
    const sid = item.dataset.radicalStatus;
    state.selectedRadicalStatus = state.selectedRadicalStatus === sid ? null : sid;
    renderRadicalsChart();
  });

  radicalsLegend.addEventListener('mouseover', (e) => {
    const item = e.target.closest('[data-radical-status]');
    if (item) renderRadicalsChart(item.dataset.radicalStatus);
  });

  radicalsLegend.addEventListener('mouseleave', () => {
    renderRadicalsChart();
  });
}

if (radicalsPie) {
  radicalsPie.addEventListener('click', () => {
    state.selectedRadicalStatus =
      state.selectedRadicalStatus === 'radicals' ? null : 'radicals';
    renderRadicalsChart();
  });
}

if (clearRadicalsBtn) {
  clearRadicalsBtn.addEventListener('click', () => {
    state.selectedRadicalStatus = null;
    renderRadicalsChart();
  });
}
}

document.addEventListener('DOMContentLoaded', init);
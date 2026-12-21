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
  parliamentViewMode: 'composition',
};
const PB_URL = 'https://api.krltkvlt.dpdns.org';
state.pb = null;
state.lobbySlug = new URLSearchParams(window.location.search).get('lobby')?.trim() || null;
state.lobbyRecord = null;
state.unsubscribeLobby = null;
state.kurultaiMembers = [];
state.kurultaiMemberById = new Map();
state.kurultaiRatings = [];
state.kurultaiRatingsAdminFilter = '';
state.unsubscribeKurultai = null;

function initPageNavigation() {
  const currentPage = document.body?.dataset.page || 'parliament-voting';
  const pageLinks = document.querySelectorAll('[data-page-link]');

  pageLinks.forEach((link) => {
    const targetPage = link.dataset.pageLink;
    const targetFile = targetPage === 'general-information' ? './general.html' : './index.html';
    const targetUrl = new URL(targetFile, window.location.href);

    // Keep the current room/session and any other URL parameters when switching pages.
    targetUrl.search = window.location.search;
    link.href = `${targetUrl.pathname}${targetUrl.search}`;
    link.classList.toggle('is-active', targetPage === currentPage);

    if (targetPage === currentPage) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}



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
    applyLanguageUpdates()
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

state.theme = localStorage.getItem('siteTheme') || 'dark';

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
      renderRadicalsChart();
    }
  });
}

function applyStaticTranslations() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    const text = t(key);
    if (text && text !== key) el.textContent = text;
  });
}

function applyLawAmendmentsToState() {
  const amendmentsMap = state.data?.lawAmendments || {};
  state.amendmentRadicalBonus = 0;
  state.amendmentStanceOverrides = {};

  Object.entries(amendmentsMap).forEach(([catId, list]) => {
    (list || []).forEach((am) => {
      state.amendmentRadicalBonus += Number(am.radicalDelta) || 0;
      if (am.stanceOverrides) {
        Object.entries(am.stanceOverrides).forEach(([ideoId, stance]) => {
          state.amendmentStanceOverrides[`${catId}:${ideoId}`] = stance;
        });
      }
    });
  });
}

function getEffectiveIdeologyLawScore(ideologyIds, catId, optionId) {
  const isEnactedOption = optionId === getActiveLawId(catId);
  const stanceScores = {
    stronglyEndorse: 2,
    endorse: 1,
    neutral: 0,
    oppose: -1,
    stronglyOppose: -2
  };

  let score = 0;
  for (const id of ideologyIds) {
    const override = isEnactedOption ? state.amendmentStanceOverrides?.[`${catId}:${id}`] : null;
    if (override && override in stanceScores) {
      score += stanceScores[override];
      continue;
    }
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
}


function applyLanguageUpdates() {
  applyLawAmendmentsToState();
  applyStaticTranslations();
  renderSiteMeta();
  initMap();
  renderLegend();

  renderStateChips();
  if (state.selectedStateId && state.data?.states?.[state.selectedStateId]) {
    renderStateDetails(state.data.states[state.selectedStateId]);
  }
  renderKurultai();

  renderParliament();
  renderParties();
  renderInterestGroups();
  renderLawsPage();
  if (state.inspectedLawCatId) {
    openLawCategoryModal(state.inspectedLawCatId);
  }
  renderNews(false, false);
  renderComments();

}

const UI_STRINGS = {
  en: {
        navKurultai: 'Kurultai',
    kurultaiEyebrow: 'House of Representatives',
    kurultaiHeading: 'Kurultai',
    kurultaiSubtitle: 'Registered room players and their seats in the Kurultai.',
    kurultaiRoomOnlyNotice: 'Select an active room session to register your seat and view the Kurultai.',
    kurultaiEmpty: 'No representatives have registered in this room yet.',
    kurultaiYourSeat: 'Your Seat',
    kurultaiLogout: 'Log out',
    kurultaiRegisterTab: 'Register',
    kurultaiLoginTab: 'Log in',
    kurultaiNameLabel: 'Name',
    kurultaiTelegramLabel: 'Telegram Username',
    kurultaiPasswordLabel: 'Password',
    kurultaiPartyLabel: 'Party',
    kurultaiIdeologyLabel: 'Ideology',
    kurultaiRegisterBtn: 'Take Seat in Kurultai',
    kurultaiLoginBtn: 'Log in',
    kurultaiSaveChanges: 'Save Changes',
    kurultaiResignSeat: 'Resign Seat',
    kurultaiSavedMsg: 'Seat updated.',
    kurultaiRegisteredMsg: 'Welcome to the Kurultai.',
    kurultaiResignConfirm: 'Remove your seat from this room?',

    enactedLawsLabel: 'Enacted Laws',
    legislativeRecordHeading: 'Enacted Laws by Party',
    chooseRoom: 'Choose Room',
    chooseRoomTitle: 'Select a Room Session',
    defaultRoomTitle: 'Initial Scenario (Default)',
    defaultRoomDesc: 'Original starting map and parties before any room events.',
    liveRoomLabel: 'Live Room',
    loadingRooms: 'Loading active rooms...',
    noActiveRooms: 'No active rooms are open right now.',
    roomLoadError: 'Could not connect to the room server. Showing default options.',
    draftRoomNotice: 'This room has been created, but the host has not started the session yet.',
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
    navParliamentVoting: 'Parliament and Voting',
    navGeneralInformation: 'General Information',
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
        navKurultai: 'Курултай',
    kurultaiEyebrow: 'Палата представителей',
    kurultaiHeading: 'Курултай',
    kurultaiSubtitle: 'Зарегистрированные игроки комнаты и их места в Курултае.',
    kurultaiRoomOnlyNotice: 'Выберите активную игровую комнату, чтобы занять своё место и просмотреть Курултай.',
    kurultaiEmpty: 'В этой комнате пока не зарегистрировался ни один представитель.',
    kurultaiYourSeat: 'Ваше место',
    kurultaiLogout: 'Выйти',
    kurultaiRegisterTab: 'Регистрация',
    kurultaiLoginTab: 'Вход',
    kurultaiNameLabel: 'Имя',
    kurultaiTelegramLabel: 'Имя пользователя Telegram',
    kurultaiPasswordLabel: 'Пароль',
    kurultaiPartyLabel: 'Партия',
    kurultaiIdeologyLabel: 'Идеология',
    kurultaiRegisterBtn: 'Занять место в Курултае',
    kurultaiLoginBtn: 'Войти',
    kurultaiSaveChanges: 'Сохранить изменения',
    kurultaiResignSeat: 'Освободить место',
    kurultaiSavedMsg: 'Место обновлено.',
    kurultaiRegisteredMsg: 'Добро пожаловать в Курултай.',
    kurultaiResignConfirm: 'Удалить ваше место из этой комнаты?',
    enactedLawsLabel: 'Принятые законы',
    legislativeRecordHeading: 'Принятые законы по партиям',

    chooseRoom: 'Выбрать комнату',
    chooseRoomTitle: 'Выбор игровой комнаты',
    defaultRoomTitle: 'Исходный сценарий (по умолчанию)',
    defaultRoomDesc: 'Начальная карта и расклад партий до начала сессии.',
    liveRoomLabel: 'Комната',
    loadingRooms: 'Загрузка активных комнат...',
    noActiveRooms: 'Сейчас нет открытых активных комнат.',
    roomLoadError: 'Не удалось подключиться к серверу комнат.',
    draftRoomNotice: 'Комната создана, но ведущий ещё не запустил сценарий.',
    mostControversialLaw: 'Самый спорный закон',
    radicalsCaused: '+{pct}% радикалов',
    noControversialLaws: 'Действующие законы сейчас не порождают радикалов.',
    radicalsEyebrow: 'Политическая стабильность',
    radicalsHeading: 'Радикалы и лоялисты',
    radicalsLabel: 'Радикалы',
    loyalistsLabel: 'Лоялисты',
    neutralActiveLabel: 'Нейтральные (идеологические)',
    igRadicalsEyebrow: 'Отношение к законам по слоям',
    igRadicalsHeading: 'Радикализм и лояльность групп интересов',
    igRadicalsFilterHeading: '{status} — доля групп интересов',
    igRadicalsHint: 'Аполитичное население остаётся нейтральным. Идеологические группы радикализируются, когда действующие законы противоречат их убеждениям.',
    radicalizedByLaws: 'Против действующих: {laws}',
    pleasedByLaws: 'Поддерживают действующие: {laws}',
    noIdeologyNeutral: 'Нет трений из-за действующих законов',
    allIdeologiesHeading: 'Все возможные идеологии',
    lawGroupTag: 'Категория закона',
    otherOptionsHeading: 'Альтернативные варианты',
    viewOptionsHint: 'Смотреть варианты ({count})',
    alternativeOptionBadge: 'Альтернатива',
    readOnlyLawNotice: 'Законы устанавливаются правительством и не могут быть изменены посетителями.',
    navLaws: 'Законы',
    lawsEyebrow: 'Управление и институты',
    lawsHeading: 'Действующие законы и реформы',
    lawsSubtitle: 'Изучайте принятые законы, сравнивайте альтернативные реформы, а также проверяйте требования и реакцию групп интересов.',
    resetLawsBtn: 'Сбросить к исходным законам',
    currentlyEnacted: 'Действует сейчас',
    availableReforms: 'Доступные реформы и альтернативы',
    enactLawBtn: 'Принять закон',
    enactedBadge: 'Действует',
    noPrerequisites: 'Особых требований нет',
    igEndorseLabel: 'Поддерживают',
    igOpposeLabel: 'Выступают против',
    popularStancesEyebrow: 'Народные настроения',
    popularStancesHeading: 'Общественные установки',
    popularStancesSubtitle: 'Преобладающие настроения в обществе и фракциях, которые нельзя ввести вручную декретом.',
    cannotEnactManually: 'Групповая установка · Нельзя принять вручную',
    socialComposition: 'Социальный состав',
    voterBase: 'Электоральная база',
    popularStancePrefix: 'Общественная позиция по: {category}',
    adoptedByParties: 'Разделяют партии',
    popAlignmentEyebrow: 'Демография и предпочтения',
    popAlignmentHeading: 'Партийная принадлежность населения',
    apoliticalLabel: 'Аполитичные',
    igAlignmentEyebrow: 'Разбивка по социальным слоям',
    igAlignmentHeading: 'Группы интересов по партиям и аполитичной доле',
    igAlignmentFilterHeading: '{party} — доля групп интересов',
    igAlignmentHint: 'Нажмите или наведите на сектор круговой диаграммы партий, чтобы увидеть, какие группы интересов аполитичны или поддерживают эту партию.',
    showAllGroups: 'Показать все',
    scopeControlled: 'Подконтрольные',
    scopeGlobal: 'Весь регион',
    overallCloutLabelControlled: 'Влияние на подконтрольных территориях',
    overallCloutLabelGlobal: 'Общее влияние в Туркестане',
    regionsCounted: 'Уездов: {count}',
    navPopulation: 'Население',
    interestGroupsEyebrow: 'Население и социальные слои',
    interestGroupsHeading: 'Население и группы интересов',
    interestGroupsSubtitle: 'Распределение политического влияния в Туркестане и идеологии, определяющие каждый социальный слой.',
    avgClout: '{pct}% влияния',
    partyAllegiance: 'Партийная приверженность',
    politicalInfluence: 'Политическое влияние',
    clickForMoreInfo: 'Нажмите для подробностей',
    ideologyTag: 'Идеология',
    ideologiesLabel: 'Идеологии',
    stanceOn: 'Позиция по: {category}',
    stronglyEndorse: 'Решительно поддерживают',
    endorse: 'Поддерживают',
    neutralTowards: 'Нейтральны к',
    oppose: 'Выступают против',
    stronglyOppose: 'Решительно против',
    heldByGroups: 'Придерживаются группы интересов',
    navParliament: 'Парламент',
    navParliamentVoting: 'Парламент и голосование',
    navGeneralInformation: 'Общая информация',
    parliamentEyebrow: 'Законодательный орган',
    parliamentHeading: 'Состав парламента',
    parliamentSubtitle: 'Каждый уезд отдаёт свои голоса лидирующей в нём партии.',
    totalSeats: 'Всего мест: {count}',
    majorityNeeded: 'Для большинства: {count}',
    seatsShare: '{seats} мест ({pct}%)',
    regionsWonCount: 'Уездов: {count}',
    partiesEyebrow: 'Участники',
    partiesHeading: 'Политические партии',
    partiesSubtitle: 'Кто они, кто их возглавляет и где они наиболее сильны.',
    representedHeading: 'Представлены в парламенте',
    unrepresentedHeading: 'Не представлены',
    representedPartiesHeading: 'Представлены в парламенте',
    unrepresentedPartiesHeading: 'Не представлены',
    datelineEdition: 'Политика · Выборы · Аналитика',
    navMap: 'Карта',
    navParties: 'Партии',
    navNews: 'Новости',
    navComments: 'Комментарии',
    mapEyebrow: 'Интерактивная карта',
    mapHeading: 'Кто и где лидирует',
    mapSubtitle: 'Каждый уезд окрашен в цвет партии с наибольшей долей голосов. Наведите для краткой сводки или выберите уезд для полного разбора.',
    stateProfileEyebrow: 'Профиль уезда',
    selectStateTitle: 'Выберите уезд',
    selectStateBody: 'Нажмите на уезд на карте или выберите его выше, чтобы увидеть столицу, население, результаты партий и ключевые факты.',
    capital: 'Столица',
    population: 'Население',
    voteShare: 'Доля голосов',
    partyPopularity: 'Популярность партий',
    keyFacts: 'Ключевые факты',
    clickForDetails: 'Нажмите для подробностей',
    clickForProfile: 'Нажмите, чтобы открыть профиль',
    ofStates: '{count} из {total} уездов',
    nonVotingTerritory: 'Неголосующая территория',
    occupiedByWhites: 'Оккупировано белыми',
    occupiedByReds: 'Оккупировано красными',
    occupiedByAlash: 'Занято Алаш-Ордой',
    nonVotingReasonPrefix: 'Уезд не голосует по причине:',
    noReasonSpecified: 'Причина не указана.',
    leadsBy: '{party} лидирует с отрывом в {margin} п.п.',
    leadsWith: '{party} лидирует с {pct}%',
    leader: 'Лидер',
    ideology: 'Идеология',
    strongholds: 'Оплоты',
    leadsIn: 'Лидирует в',
    noStatePlurality: 'Нигде не лидирует',
    newsEyebrow: 'Чтение на сегодня',
    newsHeading: 'Главные новости',
    newsSubtitle: 'Четыре случайных сообщения из архива редакции.',
    shuffleNews: 'Обновить новости',
    readDispatch: 'Читать депешу →',
    dispatch: 'Депеша',
    newsLoadedStatus: 'Загружены четыре новые заметки.',
    liveFeed: 'Предпросмотр ленты',
    commentsHeading: 'Голоса читателей',
    recentMessages: 'Последних сообщений из Telegram: {count}',
    readerFallback: 'Читатель',
    joinTelegram: 'Присоединиться и обсудить в Telegram',
    commentsFoot: 'На сайте доступен только просмотр. Ответы публикуются в нашем Telegram-канале.',
    footerNote: 'Все партии, регионы, результаты и новости на этом сайте являются художественным вымыслом.',
    followTelegram: 'Подписаться в Telegram',
    discussTelegram: 'Обсудить в Telegram',
    close: 'Закрыть'
  },

  uz: {
        navKurultai: 'Qurultoy',
    kurultaiEyebrow: 'Vakillar palatasi',
    kurultaiHeading: 'Qurultoy',
    kurultaiSubtitle: 'Xonada röyxatdan ötgan öyinçilar va ularning Qurultoydagi örinlari.',
    kurultaiRoomOnlyNotice: 'Öz örningizni röyxatdan ötkaziş va Qurultoyni köriş uçun faol xonani tanlang.',
    kurultaiEmpty: 'Uşbu xonada hali heç qanday vakil röyxatdan ötmagan.',
    kurultaiYourSeat: 'Sizning örningiz',
    kurultaiLogout: 'Çiqiş',
    kurultaiRegisterTab: 'Röyxatdan ötiş',
    kurultaiLoginTab: 'Kiriş',
    kurultaiNameLabel: 'İsm',
    kurultaiTelegramLabel: 'Telegram foydalanuvçi nomi',
    kurultaiPasswordLabel: 'Parol',
    kurultaiPartyLabel: 'Partiya',
    kurultaiIdeologyLabel: 'Mafkura',
    kurultaiRegisterBtn: 'Qurultoydan örin oliş',
    kurultaiLoginBtn: 'Kiriş',
    kurultaiSaveChanges: 'Özgarişlarni saqlaş',
    kurultaiResignSeat: 'Örindan voz keçiş',
    kurultaiSavedMsg: 'Örin yangilandi.',
    kurultaiRegisteredMsg: 'Qurultoyga xuş kelibsiz.',
    kurultaiResignConfirm: 'Uşbu xonadagi örningiz olib taşlansinmi?',
    enactedLawsLabel: 'Qabul qilingan qonunlar',
    legislativeRecordHeading: 'Partiyalar qabul qilgan qonunlar',
    chooseRoom: 'Xonani tanlaş',
    chooseRoomTitle: 'Öyin xonasini tanlang',
    defaultRoomTitle: 'Boşlanğiç ssenariy (standart)',
    defaultRoomDesc: 'Xona voqealaridan oldingi dastlabki xarita va partiyalar holati.',
    liveRoomLabel: 'Jonli xona',
    loadingRooms: 'Faol xonalar yuklanmoqda...',
    noActiveRooms: 'Hozirça oçiq faol xonalar yöq.',
    roomLoadError: 'Xonalar serveriga ulanib bölmadi.',
    draftRoomNotice: 'Xona yaratilgan, lekin boşlovçi hali ssenariyni boşlamagan.',
    mostControversialLaw: 'Eng bahsli qonun',
    radicalsCaused: '+{pct}% radikal',
    noControversialLaws: 'Amaldagi qonunlar hozirça radikallarni keltirib çiqarmayapti.',
    radicalsEyebrow: 'Siyosiy barqarorlik',
    radicalsHeading: 'Radikallar va sodiqlar',
    radicalsLabel: 'Radikallar',
    loyalistsLabel: 'Sodiqlar',
    neutralActiveLabel: 'Betaraf (mafkuraviy)',
    igRadicalsEyebrow: 'Qatlamlar böyiça qonunlarga munosabat',
    igRadicalsHeading: 'Manfaat guruhlarining radikalligi va sodiqligi',
    igRadicalsFilterHeading: '{status} — manfaat guruhlari uluşi',
    igRadicalsHint: 'Siyosatga befarq aholi betaraf qoladi. Mafkuraviy guruhlar amaldagi qonunlar ularning qarashlariga zid kelganda radikallaşadi.',
    radicalizedByLaws: 'Amaldagi qonunlarga qarşi: {laws}',
    pleasedByLaws: 'Amaldagi qonunlarni qöllaydi: {laws}',
    noIdeologyNeutral: 'Amaldagi qonunlar böyiça ziddiyat yöq',
    allIdeologiesHeading: 'Barça mumkin bölgan mafkuralar',
    lawGroupTag: 'Qonun toifasi',
    otherOptionsHeading: 'Muqobil variantlar',
    viewOptionsHint: '{count} ta variantni köriş',
    alternativeOptionBadge: 'Muqobil',
    readOnlyLawNotice: 'Qonunlar hukumat tomonidan belgilanadi va mehmonlar tomonidan özgartirilmaydi.',
    navLaws: 'Qonunlar',
    lawsEyebrow: 'Boşqaruv va institutlar',
    lawsHeading: 'Amaldagi qonunlar va islohotlar',
    lawsSubtitle: 'Qabul qilingan qonunlarni közdan keçiring, muqobil islohotlarni taqqoslang hamda talablar va manfaat guruhlari munosabatini öqing.',
    resetLawsBtn: 'Boshlanğiç qonunlarga qaytarish',
    currentlyEnacted: 'Hozir amalda',
    availableReforms: 'Mavjud islohotlar va muqobillar',
    enactLawBtn: 'Qonunni qabul qiliş',
    enactedBadge: 'Amalda',
    noPrerequisites: 'Maxsus talablar yöq',
    igEndorseLabel: 'Qöllab-quvvatlaydi',
    igOpposeLabel: 'Qarşi çiqadi',
    popularStancesEyebrow: 'Xalq kayfiyati',
    popularStancesHeading: 'İjtimoiy qarashlar',
    popularStancesSubtitle: 'Farmon bilan qölda joriy etib bölmaydigan, jamiyat va guruhlarda ustuvor bölgan qarashlar.',
    cannotEnactManually: 'Guruh qarashi · Qölda qabul qilib bölmaydi',
    socialComposition: 'İjtimoiy tarkib',
    voterBase: 'Saylovçilar bazasi',
    popularStancePrefix: '{category} böyiça umumiy qarash',
    adoptedByParties: 'Qabul qilgan partiyalar',
    popAlignmentEyebrow: 'Demografiya va moyillik',
    popAlignmentHeading: 'Aholining partiyalarga mansubligi',
    apoliticalLabel: 'Siyosatga befarq',
    igAlignmentEyebrow: 'İjtimoiy qatlamlar kesimi',
    igAlignmentHeading: 'Partiyalar va befarq uluş böyiça manfaat guruhlari',
    igAlignmentFilterHeading: '{party} — manfaat guruhlari uluşi',
    igAlignmentHint: 'Qaysi manfaat guruhlari siyosatga befarq ekanini yoki uşbu partiyani qöllab-quvvatlaşini köriş uçun doiraviy diagramma bölagini bosing yoki ustiga keling.',
    showAllGroups: 'Barçasini körsatiş',
    scopeControlled: 'Nazorat ostidagi',
    scopeGlobal: 'Umumiy',
    overallCloutLabelControlled: 'Nazorat ostidagi hududlardagi nufuz',
    overallCloutLabelGlobal: 'Butun Turkistondagi nufuz',
    regionsCounted: '{count} ta uyezd',
    navPopulation: 'Aholi',
    interestGroupsEyebrow: 'Aholi va ijtimoiy qatlamlar',
    interestGroupsHeading: 'Aholi va manfaat guruhlari',
    interestGroupsSubtitle: 'Turkiston böylab siyosiy nufuz taqsimoti va har bir ijtimoiy qatlamni belgilovçi mafkuralar.',
    avgClout: '{pct}% nufuz',
    partyAllegiance: 'Partiyaviy sodiqlik',
    politicalInfluence: 'Siyosiy ta’sir',
    clickForMoreInfo: 'Batafsil ma’lumot uçun bosing',
    ideologyTag: 'Mafkura',
    ideologiesLabel: 'Mafkuralar',
    stanceOn: '{category} böyiça pozitsiya',
    stronglyEndorse: 'Qat’iy qöllab-quvvatlaydi',
    endorse: 'Qöllab-quvvatlaydi',
    neutralTowards: 'Betaraf munosabatda',
    oppose: 'Qarşi çiqadi',
    stronglyOppose: 'Qat’iy qarşi çiqadi',
    heldByGroups: 'Uşbu mafkuraga ega manfaat guruhlari',
    navParliament: 'Parlament',
    navParliamentVoting: 'Parlament va ovoz berish',
    navGeneralInformation: 'Umumiy ma’lumot',
    parliamentEyebrow: 'Qonun çiqaruvçi organ',
    parliamentHeading: 'Parlament tarkibi',
    parliamentSubtitle: 'Har bir uyezd öz ovozlarini özi hududida yetakçilik qilayotgan partiyaga beradi.',
    totalSeats: 'Jami örinlar: {count}',
    majorityNeeded: 'Köpçilik uçun: {count}',
    seatsShare: '{seats} örin ({pct}%)',
    regionsWonCount: '{count} ta uyezd',
    partiesEyebrow: 'Da’vogarlar',
    partiesHeading: 'Siyosiy partiyalar',
    partiesSubtitle: 'Ular kimlar, ularga kim rahbarlik qiladi va qayerda eng kuçli.',
    representedHeading: 'Parlamentda vakillikka ega',
    unrepresentedHeading: 'Vakillikka ega emas',
    representedPartiesHeading: 'Parlamentda vakillikka ega',
    unrepresentedPartiesHeading: 'Vakillikka ega emas',
    datelineEdition: 'Siyosat · Saylovlar · Tahlil',
    navMap: 'Xarita',
    navParties: 'Partiyalar',
    navNews: 'Yangiliklar',
    navComments: 'İzohlar',
    mapEyebrow: 'İnteraktiv xarita',
    mapHeading: 'Kim qayerda yetakçi',
    mapSubtitle: 'Har bir uyezd eng köp ovoz olgan partiya rangiga böyalgan. Qisqaça ma’lumot uçun ustiga keling, töliq tahlil uçun esa uyezdni tanlang.',
    stateProfileEyebrow: 'Uyezd profili',
    selectStateTitle: 'Uyezdni tanlang',
    selectStateBody: 'Poytaxti, aholisi, partiya natijalari va asosiy faktlarni köriş uçun xaritadagi uyezdni bosing yoki yuqoridan tanlang.',
    capital: 'Markazi',
    population: 'Aholisi',
    voteShare: 'Ovoz uluşi',
    partyPopularity: 'Partiyalar maşhurligi',
    keyFacts: 'Asosiy faktlar',
    clickForDetails: 'Tafsilotlar uçun bosing',
    clickForProfile: 'Profilni köriş uçun bosing',
    ofStates: '{total} uyezddan {count} tasi',
    nonVotingTerritory: 'Ovoz bermaydigan hudud',
    occupiedByWhites: 'Oqlar tomonidan egallangan',
    occupiedByReds: 'Qizillar tomonidan egallangan',
    occupiedByAlash: 'Alaş nazorati ostida',
    nonVotingReasonPrefix: 'Uyezd quyidagi sababga köra ovoz bermayapti:',
    noReasonSpecified: 'Sabab körsatilmagan.',
    leadsBy: '{party} {margin} foiz band farq bilan yetakçilik qilmoqda',
    leadsWith: '{party} {pct}% bilan yetakçilik qilmoqda',
    leader: 'Yetakçi',
    ideology: 'Mafkura',
    strongholds: 'Tayanç hududlar',
    leadsIn: 'Yetakçilik qilayotgan uyezdlar',
    noStatePlurality: 'Heç bir uyezdda yetakçi emas',
    newsEyebrow: 'Bugungi mutolaa',
    newsHeading: 'Asosiy xabarlar',
    newsSubtitle: 'Tahririyat arxividan tasodifiy tanlangan tört ta xabar.',
    shuffleNews: 'Yangiliklarni yangilaş',
    readDispatch: 'Xabarnomani öqiş →',
    dispatch: 'Xabarnoma',
    newsLoadedStatus: 'Tört ta yangi xabar yuklandi.',
    liveFeed: 'Jonli lenta körinişi',
    commentsHeading: 'Öquvçilar fikri',
    recentMessages: 'Telegram’dagi sönggi {count} ta xabar',
    readerFallback: 'Öquvçi',
    joinTelegram: 'Telegram’da qöşiliş va izoh qoldiriş',
    commentsFoot: 'Saytda faqat öqiş mumkin. Javoblar Telegram kanalimizda e’lon qilinadi.',
    footerNote: 'Uşbu saytdagi barça partiyalar, hududlar, natijalar va xabarlar badiiy töqima hisoblanadi.',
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

  if (!lawEntries.length || activePool <= 0) {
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

    let lawScore = getEffectiveIdeologyLawScore(ideologyIds, catId, activeId);

    // Enacting party boosts loyalty among interest groups in its voter base
    const sponsorId = state.data?.lawSponsors?.[catId];
    if (sponsorId) {
      const sponsorSupport = Number(group.support?.[sponsorId]) || 0;
      if (sponsorSupport >= 45) lawScore += 2;
      else if (sponsorSupport >= 20) lawScore += 1;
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

  const bonus = Number(state.amendmentRadicalBonus) || 0;
  if (bonus !== 0) {
    const nextRadicals = Math.max(0, Math.min(100, totals.radicals + bonus));
    const appliedDelta = nextRadicals - totals.radicals;
    totals.radicals = Number(nextRadicals.toFixed(1));
    if (appliedDelta > 0) {
      const fromNeutral = Math.min(totals.neutral, appliedDelta);
      totals.neutral = Number((totals.neutral - fromNeutral).toFixed(1));
      const rem = appliedDelta - fromNeutral;
      if (rem > 0) {
        totals.apolitical = Number(Math.max(0, totals.apolitical - rem).toFixed(1));
      }
    } else if (appliedDelta < 0) {
      totals.neutral = Number((totals.neutral - appliedDelta).toFixed(1));
    }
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

  const telegramUrl =
    site.telegramUrl || state.data?.telegramChannelUrl || 'https://t.me/+vNRX4_hP69xlNjIy';
  document.querySelectorAll('[data-telegram]').forEach((el) => {
    el.href = telegramUrl;
    el.target = '_blank';
    el.rel = 'noopener noreferrer';
  });
  const banner = $('roomSessionBanner');
  const roomBtnLabel = $('chooseRoomLabel');
  if (state.lobbyRecord) {
    const liveTitle = state.lobbyRecord.title || state.lobbySlug;
    if (banner) {
      banner.hidden = false;
      banner.innerHTML = `${escapeHtml(t('liveRoomLabel'))}: <strong>${escapeHtml(liveTitle)}</strong>`;
    }
    if (roomBtnLabel) roomBtnLabel.textContent = liveTitle;
  } else {
    if (banner) {
      banner.hidden = true;
      banner.textContent = '';
    }
    if (roomBtnLabel) roomBtnLabel.textContent = t('chooseRoom');
  }

}

/* ---------------- IDEOLOGY ---------------- */

function getIdeology(id) {
  const reg = state.data?.ideologies;
  if (!reg || !id) return null;
  if (Array.isArray(reg)) return reg.find((i) => i.id === id) || null;
  return reg[id] ? { id, ...reg[id] } : null;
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
  renderLawsPage()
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
      return `<span class="v3-law-term" tabindex="0" data-law-id="${escapeHtml(entry)}">${label}</span>`;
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
  let raw = Array.isArray(override) ? override : Array.isArray(party.ideologies) ? party.ideologies : [];
  if (!raw.length && party.ideology) {
    const legacyNames = String(party.ideology).split(',').map((name) => name.trim().toLowerCase()).filter(Boolean);
    raw = legacyNames.map((legacyName) => getAllIdeologies().find((ideo) =>
      [ideo.id, ideo.name, ideo.nameRu, ideo.nameUz].some((value) => String(value || '').trim().toLowerCase() === legacyName)
    )?.id).filter(Boolean);
  }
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
  if ($('lawInspectorModal')?.hidden !== false) {
    document.documentElement.classList.remove('modal-open');
  }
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
  renderRadicalsChart();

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
  renderRadicalsChart();
  if (state.inspectedLawCatId) {
    openLawCategoryModal(state.inspectedLawCatId);
  }
}

function resetActiveLaws() {
  state.activeLaws = {};
  renderLawsPage();
  renderRadicalsChart();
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
  const isEnactedOption = optionId === getActiveLawId(catId);
  const sponsorId = isEnactedOption ? state.data?.lawSponsors?.[catId] : null;

  (state.data?.interestGroups || []).forEach((g) => {
    const score = getEffectiveIdeologyLawScore(getGroupIdeologyIds(g), catId, optionId);
    if (score > 0) endorse.push({ name: pick(g, 'name'), color: g.color || 'var(--ink)', strong: score >= 2 });
    else if (score < 0) oppose.push({ name: pick(g, 'name'), color: g.color || 'var(--ink)', strong: score <= -2 });
  });

  (state.data?.parties || [])
    .filter((p) => !isUnvotableParty(p))
    .forEach((p) => {
      let score = getEffectiveIdeologyLawScore(getPartyIdeologyIds(p), catId, optionId);
      if (sponsorId && p.id === sponsorId && score <= 0) score = 1;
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
      const sponsorId = state.data?.lawSponsors?.[catId];
      const sponsorParty = sponsorId ? getParty(sponsorId) : null;
      const sponsorTagHtml = sponsorParty
        ? `<div style="margin-top:4px;font-size:0.78rem;display:flex;align-items:center;gap:5px;opacity:0.9;">
         <span class="swatch" style="width:8px;height:8px;background:${escapeHtml(sponsorParty.color)}"></span>
         <span>Passed by <strong>${escapeHtml(pick(sponsorParty, 'shortName') || pick(sponsorParty, 'name'))}</strong></span>
       </div>`
        : '';
      const catAmendments = state.data?.lawAmendments?.[catId] || [];
      const amendmentsHtml = catAmendments.length
        ? `<div class="v3-law-amendments" style="margin-top:6px;font-size:0.8rem;opacity:0.9;">
       ${catAmendments.map((a) => `<div>+ <strong>${escapeHtml(a.title)}</strong>${a.radicalDelta ? ` (${a.radicalDelta > 0 ? '+' : ''}${a.radicalDelta}% radicals)` : ''}</div>`).join('')}
     </div>`
        : '';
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
          ${escapeHtml(activeOpt ? pick(activeOpt, 'name') : '-')}
        </div>
        ${sponsorTagHtml}
        ${amendmentsHtml}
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
  let recordBox = $('partyLegislativeRecord');
  if (!recordBox && lawsGrid.parentElement) {
    recordBox = document.createElement('div');
    recordBox.id = 'partyLegislativeRecord';
    recordBox.style.marginTop = '1.25rem';
    lawsGrid.insertAdjacentElement('afterend', recordBox);
  }

  if (recordBox) {
    const byParty = new Map();
    Object.entries(state.data?.lawSponsors || {}).forEach(([catId, partyId]) => {
      const party = partyId ? getParty(partyId) : null;
      const cat = state.data?.laws?.[catId];
      const activeId = getActiveLawId(catId);
      const activeOpt = activeId ? cat?.options?.[activeId] : null;
      if (!party || !cat || !activeOpt) return;

      if (!byParty.has(partyId)) {
        byParty.set(partyId, { party, items: [] });
      }
      byParty.get(partyId).items.push({
        catId,
        catName: pick(cat, 'name'),
        lawName: pick(activeOpt, 'name'),
        icon: activeOpt.icon || cat.icon || '⚖'
      });
    });

    if (!byParty.size) {
      recordBox.innerHTML = '';
      recordBox.hidden = true;
    } else {
      recordBox.hidden = false;
      recordBox.innerHTML = `
        <h3 class="sub-head" style="margin-bottom:0.65rem;">${escapeHtml(t('legislativeRecordHeading'))}</h3>
        <div class="party-grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:0.75rem;">
          ${[...byParty.values()]
          .map(
            ({ party, items }) => `
              <div class="law-alt-item" style="border-left:3px solid ${escapeHtml(party.color || 'var(--ink)')};">
                <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
                  <span class="swatch" style="background:${escapeHtml(party.color || 'var(--ink)')}"></span>
                  <strong>${escapeHtml(pick(party, 'name'))}</strong>
                </div>
                <ul class="party-vb-list">
                  ${items
                .map(
                  (it) => `
                      <li class="party-vb-pill" style="cursor:pointer;" data-open-law-cat="${escapeHtml(it.catId)}" title="${escapeHtml(it.catName)}">
                        <span aria-hidden="true">${escapeHtml(it.icon)}</span>
                        <span>${escapeHtml(it.lawName)}</span>
                      </li>`
                )
                .join('')}
                </ul>
              </div>`
          )
          .join('')}
        </div>`;
    }
  }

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
  if (!cat) return;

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
  const sponsorId = state.data?.lawSponsors?.[catId];
  const sponsorParty = sponsorId ? getParty(sponsorId) : null;
  const modalSponsorHtml = sponsorParty
    ? `<div style="margin:8px 0;font-size:0.84rem;">
         <span class="law-status-pill" style="border-left:3px solid ${escapeHtml(sponsorParty.color || '#D4AF6A')};">
           Passed by <strong>${escapeHtml(pick(sponsorParty, 'name'))}</strong>
         </span>
       </div>`
    : '';
  const catAmendments = state.data?.lawAmendments?.[catId] || [];
  const modalAmendmentsHtml = catAmendments.length
    ? `<div class="v3-law-amendments" style="margin:10px 0;padding:10px 12px;border-left:3px solid #D4AF6A;background:rgba(212,175,106,0.08);">
         <strong>Active Coalition Amendments</strong>
         ${catAmendments.map((a) => `
           <div style="margin-top:6px;">
             <div><strong>${escapeHtml(a.title)}</strong>${a.radicalDelta ? ` · <span>+${a.radicalDelta}% radicals</span>` : ''}</div>
             ${a.description ? `<div style="font-size:0.85rem;opacity:0.85;">${escapeHtml(a.description)}</div>` : ''}
           </div>`).join('')}
       </div>`
    : '';
  bodyEl.innerHTML = `${modalSponsorHtml}${modalAmendmentsHtml}${activeHtml}${alternativesHtml}`;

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
    if (scope === 'controlled' && isNonVotingRegion(region)) return;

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
  const cx = 210;
  const cy = 208;

  let rows;
  let rInner;
  let rOuter;
  let maxDotR;

  if (totalSeats <= 14) {
    rows = 1;
    rInner = 132;
    rOuter = 132;
    maxDotR = 13;
  } else if (totalSeats <= 32) {
    rows = 2;
    rInner = 106;
    rOuter = 160;
    maxDotR = 10.5;
  } else {
    rows = Math.max(3, Math.min(8, Math.round(Math.sqrt(totalSeats / 2.6))));
    rInner = 78;
    rOuter = 178;
    maxDotR = 7.6;
  }

  const step = rows > 1 ? (rOuter - rInner) / (rows - 1) : 0;
  const radii = Array.from({ length: rows }, (_, i) => rInner + i * step);
  const weightSum = radii.reduce((acc, r) => acc + r, 0);

  const exact = radii.map((r) => (totalSeats * r) / weightSum);
  const counts = exact.map(Math.floor);
  const rem = totalSeats - counts.reduce((a, b) => a + b, 0);

  exact
    .map((v, i) => ({ i, frac: v - counts[i] }))
    .sort((a, b) => b.frac - a.frac)
    .slice(0, rem)
    .forEach(({ i }) => { counts[i] += 1; });

  const dots = [];
  let minGap = step || 36;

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
  const dotR = Math.max(3.5, Math.min(maxDotR, minGap * 0.36));
  return { dots, dotR, cx, cy };
}

function bindParliamentEvents(card) {
  if (!card || card.dataset.bound) return;
  card.dataset.bound = '1';

  card.addEventListener('click', (e) => {
    const modeButton = e.target.closest('[data-parliament-mode]');
    if (!modeButton || modeButton.disabled) return;
    state.parliamentViewMode = modeButton.dataset.parliamentMode === 'vote' ? 'vote' : 'composition';
    renderParliament();
  });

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


const PARLIAMENT_VOTE_COLORS = { for: '#279B62', against: '#C94C4C', abstain: '#929292' };

function getPendingLawForParliament() {
  const pending = state.data?.pendingLaw;
  if (!pending || !pending.catId || !pending.targetOptId) return null;
  return pending;
}

function getLawOptionLabel(catId, optionId) {
  const cat = state.data?.laws?.[catId];
  const opt = cat?.options?.[optionId];
  return opt ? pick(opt, 'name') : optionId;
}

function normalizeLawOptionId(categoryId, optionId) {
  // Older ideology records used descriptive IDs that differ from the
  // canonical IDs in the current law registry.
  const aliases = {
    governance_system: {
      unitary_centralism: 'unitary',
      federative_autonomy: 'federative'
    }
  };
  return aliases[categoryId]?.[optionId] || optionId;
}

function getPartyIdeologyVoteInfluences(party, pending) {
  const ideologyIds = getPartyIdeologyIds(party);
  const targetOptionId = normalizeLawOptionId(pending.catId, pending.targetOptId);
  const scores = { stronglyEndorse: 2, endorse: 1, neutral: 0, oppose: -1, stronglyOppose: -2 };
  const influences = [];
  let total = 0;
  const legacyLabels = String(party?.ideology || '').split(',').map((name) => name.trim()).filter(Boolean);
  if (!ideologyIds.length && legacyLabels.length) {
    legacyLabels.forEach((name) => influences.push({
      id: `legacy:${name}`, name, score: 0, stanceLabel: 'No matching ideology stance data'
    }));
  }

  ideologyIds.forEach((id) => {
    const ideology = getIdeology(id);
    if (!ideology) return;
    const override = state.data?.lawAmendments
      ? state.amendmentStanceOverrides?.[`${pending.catId}:${id}`]
      : null;
    let score = 0;
    let stanceLabel = 'Neutral';
    if (override && Object.prototype.hasOwnProperty.call(scores, override)) {
      score = scores[override];
      stanceLabel = override;
    } else {
      const stance = (ideology.stances || []).find((item) => item.category === pending.catId);
      if (stance) {
        const hasOption = (list) => Array.isArray(list) &&
          list.some((optionId) => normalizeLawOptionId(pending.catId, optionId) === targetOptionId);
        if (hasOption(stance.stronglyEndorse)) score = 2;
        else if (hasOption(stance.endorse)) score = 1;
        else if (hasOption(stance.stronglyOppose)) score = -2;
        else if (hasOption(stance.oppose)) score = -1;
      }
      stanceLabel = score === 2 ? 'Strongly supports' : score === 1 ? 'Supports' : score === -1 ? 'Opposes' : score === -2 ? 'Strongly opposes' : 'Neutral';
    }
    total += score;
    influences.push({ id, name: pick(ideology, 'name'), score, stanceLabel });
  });
  return { total, influences };
}

function getKurultaiPartyBallots(pending) {
  const counts = { for: 0, against: 0, abstain: 0 };
  const votes = pending?.kurultaiVotes || {};
  const members = state.kurultaiMembers || [];
  const voteEntries = Object.entries(votes);
  voteEntries.forEach(([memberId, raw]) => {
    const member = members.find((m) => m.id === memberId);
    if (!member) return;
    const choice = typeof raw === 'string' ? raw : raw?.vote || raw?.choice;
    const normalized = String(choice || '').toLowerCase();
    if (['for', 'yes', 'support'].includes(normalized)) counts.for += 1;
    else if (['against', 'no', 'oppose'].includes(normalized)) counts.against += 1;
    else if (['abstain', 'abstained'].includes(normalized)) counts.abstain += 1;
  });
  const byParty = {};
  members.forEach((member) => {
    const raw = votes[member.id];
    if (raw == null) return;
    const choice = typeof raw === 'string' ? raw : raw?.vote || raw?.choice;
    const normalized = String(choice || '').toLowerCase();
    const bucket = ['for', 'yes', 'support'].includes(normalized) ? 'for'
      : ['against', 'no', 'oppose'].includes(normalized) ? 'against'
      : ['abstain', 'abstained'].includes(normalized) ? 'abstain' : null;
    if (!bucket || !member.party_id) return;
    byParty[member.party_id] ||= { for: 0, against: 0, abstain: 0, total: 0 };
    byParty[member.party_id][bucket] += 1;
    byParty[member.party_id].total += 1;
  });
  return { counts, byParty };
}

function allocateWholeSeats(seats, shares) {
  const keys = ['for', 'against', 'abstain'];
  const total = keys.reduce((sum, key) => sum + (Number(shares[key]) || 0), 0);
  if (!total) return { for: 0, against: 0, abstain: 0 };
  const exact = keys.map((key) => seats * (Number(shares[key]) || 0) / total);
  const result = exact.map(Math.floor);
  let remainder = seats - result.reduce((a, b) => a + b, 0);
  exact.map((value, index) => ({ index, fraction: value - result[index] }))
    .sort((a, b) => b.fraction - a.fraction)
    .slice(0, remainder)
    .forEach(({ index }) => { result[index] += 1; });
  return { for: result[0], against: result[1], abstain: result[2] };
}

function calculateAnticipatoryKengash(standings, pending) {
  const { byParty } = getKurultaiPartyBallots(pending);
  let totalVotes = { for: 0, against: 0, abstain: 0 };
  const parties = standings.map((party) => {
    const ideology = getPartyIdeologyVoteInfluences(getParty(party.partyId), pending);
    const ideologyPosition = ideology.total > 0 ? 'for' : ideology.total < 0 ? 'against' : 'neutral';
    const kurultai = byParty[party.partyId] || { for: 0, against: 0, abstain: 0, total: 0 };
    let seats;
    if (ideologyPosition === 'for') seats = { for: party.seats, against: 0, abstain: 0 };
    else if (ideologyPosition === 'against') seats = { for: 0, against: party.seats, abstain: 0 };
    else seats = kurultai.total > 0
      ? allocateWholeSeats(party.seats, kurultai)
      : { for: 0, against: 0, abstain: party.seats };
    Object.keys(totalVotes).forEach((key) => { totalVotes[key] += seats[key]; });
    const cast = seats.for + seats.against + seats.abstain;
    return {
      ...party, voteSeats: seats,
      votePcts: Object.fromEntries(Object.keys(seats).map((key) => [key, cast ? (seats[key] / cast * 100) : 0])),
      ideologyPosition, ideologyInfluences: ideology.influences,
      ideologyScore: ideology.total, kurultai
    };
  });
  return { parties, totalVotes };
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
  const pending = getPendingLawForParliament();
  const voteMode = state.parliamentViewMode === 'vote' && !!pending;
  const projection = voteMode ? calculateAnticipatoryKengash(standings, pending) : null;
  const displayedStandings = voteMode ? projection.parties : standings;
  state.parliamentById = new Map(displayedStandings.map((s) => [s.partyId, s]));

  const modeToggle = $('parliamentModeToggle');
  if (modeToggle) {
    modeToggle.querySelectorAll('[data-parliament-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.parliamentMode === (voteMode ? 'vote' : 'composition'));
      btn.disabled = btn.dataset.parliamentMode === 'vote' && !pending;
    });
  }
  const voteSummary = $('parliamentVoteSummary');
  if (voteSummary) {
    voteSummary.hidden = !voteMode;
    if (voteMode) {
      const projected = projection.totalVotes;
      voteSummary.innerHTML = `<strong>${escapeHtml(getLawOptionLabel(pending.catId, pending.targetOptId))}</strong><span>Anticipatory Kengash · ${projected.for} For · ${projected.against} Against · ${projected.abstain} Abstain</span>`;
    }
  }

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

  if (hemiSvg) {
    const { dots, dotR, cx, cy } = buildHemicycleDots(totalSeats);
    const expanded = displayedStandings.flatMap((s) => Array(s.seats).fill(s));
    const circles = dots.map((pt, idx) => {
      const party = expanded[idx];
      if (!party) return '';
      let fill = party.color;
      let vote = '';
      if (voteMode) {
        const localIndex = expanded.slice(0, idx + 1).filter((item) => item.partyId === party.partyId).length;
        const allocation = party.voteSeats;
        const key = localIndex <= allocation.for ? 'for'
          : localIndex <= allocation.for + allocation.against ? 'against' : 'abstain';
        fill = PARLIAMENT_VOTE_COLORS[key];
        vote = ` data-vote="${key}"`;
      }
      return `<circle class="hemicycle-seat" cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${dotR.toFixed(1)}" fill="${escapeHtml(fill)}" data-party-id="${escapeHtml(party.partyId)}" data-has-tip="1"${vote} />`;
    }).join('');
    hemiSvg.innerHTML = `${circles}<text class="hemicycle-total" x="${cx}" y="${cy - 2}">${totalSeats}</text>`;
  }

  const pieData = voteMode
    ? [
        { key: 'for', label: 'For', value: projection.totalVotes.for, color: PARLIAMENT_VOTE_COLORS.for },
        { key: 'against', label: 'Against', value: projection.totalVotes.against, color: PARLIAMENT_VOTE_COLORS.against },
        { key: 'abstain', label: 'Abstain', value: projection.totalVotes.abstain, color: PARLIAMENT_VOTE_COLORS.abstain }
      ]
    : standings.map((s) => ({ key: s.partyId, label: s.name, value: s.seats, color: s.color }));
  const pieTotal = pieData.reduce((sum, item) => sum + item.value, 0);
  const cx = 160, cy = 160, r = 142, pop = 9;
  let angle = -Math.PI / 2;
  pieSvg.innerHTML = pieData.filter((item) => item.value > 0).map((item) => {
    const frac = pieTotal ? item.value / pieTotal : 0;
    const sweep = frac * Math.PI * 2, end = angle + sweep, mid = angle + sweep / 2;
    let shapeHtml, styleAttr = '';
    if (frac >= 0.9999) shapeHtml = `<circle class="pie-slice-shape" cx="${cx}" cy="${cy}" r="${r}" fill="${item.color}" />`;
    else {
      const dx = (Math.cos(mid) * pop).toFixed(2), dy = (Math.sin(mid) * pop).toFixed(2);
      styleAttr = ` style="--dx:${dx}px;--dy:${dy}px"`;
      const x1 = (cx + r * Math.cos(angle)).toFixed(2), y1 = (cy + r * Math.sin(angle)).toFixed(2);
      const x2 = (cx + r * Math.cos(end)).toFixed(2), y2 = (cy + r * Math.sin(end)).toFixed(2);
      shapeHtml = `<path class="pie-slice-shape" d="M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${sweep > Math.PI ? 1 : 0} 1 ${x2} ${y2} Z" fill="${item.color}" />`;
    }
    const textHtml = frac >= 0.06 ? `<text class="pie-slice-label" x="${(cx + (frac >= .9999 ? 0 : r * .64) * Math.cos(mid)).toFixed(1)}" y="${(cy + (frac >= .9999 ? 0 : r * .64) * Math.sin(mid)).toFixed(1)}" fill="${getContrastInk(item.color)}">${Math.round(frac * 100)}%</text>` : '';
    angle = end;
    return `<g class="pie-slice" tabindex="0" role="img" aria-label="${escapeHtml(item.label)}: ${item.value} seats"${styleAttr}>${shapeHtml}${textHtml}</g>`;
  }).join('');

  list.innerHTML = displayedStandings.map((s) => {
    if (!voteMode) {
      return `<li class="parliament-row" tabindex="0" data-party-id="${escapeHtml(s.partyId)}">
        <div class="parliament-row-head"><span class="bar-name"><span class="swatch" style="background:${escapeHtml(s.color)}"></span><span>${escapeHtml(s.name)}</span>${s.shortName ? `<span class="bar-short">${escapeHtml(s.shortName)}</span>` : ''}</span>
        <span class="parliament-row-seats">${s.seats} <small>(${s.pct}% · ${escapeHtml(t('regionsWonCount', { count: s.regions.length }))})</small></span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${s.pct}%;background:${escapeHtml(s.color)}"></div></div>
        <p class="parliament-row-regions">${escapeHtml(s.regions.join(', '))}</p>
      </li>`;
    }
    const total = s.seats || 1;
    const pct = (key) => (s.voteSeats[key] / total * 100).toFixed(1);
    const ideologyText = s.ideologyInfluences.length
      ? s.ideologyInfluences.map((ideo) => `${ideo.name}: ${ideo.stanceLabel}`).join(' · ')
      : 'No assigned party ideologies; neutral projection';
    return `<li class="parliament-row parliament-row--vote" tabindex="0" data-party-id="${escapeHtml(s.partyId)}">
      <div class="parliament-row-head"><span class="bar-name"><span class="swatch" style="background:${escapeHtml(s.color)}"></span><span>${escapeHtml(s.name)}</span>${s.shortName ? `<span class="bar-short">${escapeHtml(s.shortName)}</span>` : ''}</span>
      <span class="parliament-row-seats">${s.seats} seats</span></div>
      <div class="vote-split-track">
        <span class="vote-split-for" style="width:${pct('for')}%"></span>
        <span class="vote-split-against" style="width:${pct('against')}%"></span>
        <span class="vote-split-abstain" style="width:${pct('abstain')}%"></span>
      </div>
      <div class="vote-split-labels"><span>For ${pct('for')}% (${s.voteSeats.for})</span><span>Against ${pct('against')}% (${s.voteSeats.against})</span><span>Abstain ${pct('abstain')}% (${s.voteSeats.abstain})</span></div>
      <p class="parliament-row-regions"><strong>Ideological influence:</strong> ${escapeHtml(ideologyText)}</p>
      <p class="parliament-row-regions">Party ideological position: <strong>${s.ideologyPosition === 'for' ? 'For' : s.ideologyPosition === 'against' ? 'Against' : 'Neutral / Kurultai-proportional'}</strong>${s.ideologyPosition === 'neutral' ? ` · Kurultai ballots: ${s.kurultai.for} For, ${s.kurultai.against} Against, ${s.kurultai.abstain} Abstain` : ''}</p>
    </li>`;
  }).join('');
}

/* ---------------- KURULTAI (HOUSE OF REPRESENTATIVES) ---------------- */

function normalizeTelegram(raw) {
  return String(raw || '').trim().replace(/^@+/, '').replace(/\s+/g, '');
}

function buildKurultaiUsername(slug, name) {
  const safeSlug = String(slug || 'default').toLowerCase().replace(/[^a-z0-9]/g, '_');
  const safeName = String(name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return `${safeSlug}__${safeName || 'rep'}`.slice(0, 120);
}

function showKurultaiFeedback(msg, isError = false) {
  const el = $('kurultaiFeedback');
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('is-error', isError);
  el.hidden = !msg;
}

function getCurrentKurultaiMember() {
  const pb = getPocketBaseClient();
  if (!pb?.authStore?.isValid) return null;
  const model = pb.authStore.model;
  if (model?.collectionName !== 'kurultai_members') return null;
  if (state.lobbyRecord?.id && model.lobby !== state.lobbyRecord.id) return null;
  return model;
}

function populateKurultaiSelects() {
  const parties = getVotableParties();
  const ideologies = getAllIdeologies();

  const partyOpts = parties
    .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(pick(p, 'name'))}</option>`)
    .join('');
  const ideoOpts = ideologies
    .map((i) => `<option value="${escapeHtml(i.id)}">${escapeHtml(i.icon || '◆')} ${escapeHtml(pick(i, 'name'))}</option>`)
    .join('');

  ['kurultaiRegParty', 'kurultaiUpdateParty'].forEach((id) => {
    const sel = $(id);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = partyOpts;
    if (prev && parties.some((p) => p.id === prev)) sel.value = prev;
  });

  ['kurultaiRegIdeology', 'kurultaiUpdateIdeology'].forEach((id) => {
    const sel = $(id);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = ideoOpts;
    if (prev && ideologies.some((i) => i.id === prev)) sel.value = prev;
  });
}

function syncKurultaiAuthUI() {
  const notice = $('kurultaiRoomRequired');
  const content = $('kurultaiContent');
  const hasRoom = Boolean(state.lobbyRecord?.id);

  if (notice) notice.hidden = hasRoom;
  if (content) content.hidden = !hasRoom;
  if (!hasRoom) return;

  populateKurultaiSelects();

  const member = getCurrentKurultaiMember();
  const guestPanel = $('kurultaiGuestPanel');
  const memberPanel = $('kurultaiMemberPanel');

  if (member) {
    if (guestPanel) guestPanel.hidden = true;
    if (memberPanel) memberPanel.hidden = false;
    if ($('kurultaiMemberName')) $('kurultaiMemberName').textContent = member.name || '';
    if ($('kurultaiMemberTg')) {
      $('kurultaiMemberTg').textContent = member.telegram ? `@${normalizeTelegram(member.telegram)}` : '';
    }
    if ($('kurultaiUpdateParty')) $('kurultaiUpdateParty').value = member.party_id || '';
    if ($('kurultaiUpdateIdeology')) $('kurultaiUpdateIdeology').value = member.ideology_id || '';
    if ($('kurultaiUpdateTelegram')) $('kurultaiUpdateTelegram').value = member.telegram ? `@${normalizeTelegram(member.telegram)}` : '';
  } else {
    if (guestPanel) guestPanel.hidden = false;
    if (memberPanel) memberPanel.hidden = true;
  }
}

function getKurultaiVoteValue(rawVote) {
  const value = typeof rawVote === 'string' ? rawVote : rawVote?.vote || rawVote?.choice;
  const normalized = String(value || '').toLowerCase();
  return ['for', 'against', 'abstain'].includes(normalized) ? normalized : '';
}

function renderKurultaiKengashForecast(pending) {
  const { totalSeats, majority, standings } = getParliamentData();
  const supportEl = $('kurultaiForecastSupportIdeologies');
  const opposeEl = $('kurultaiForecastOpposeIdeologies');
  const verdictEl = $('kurultaiForecastVerdict');
  const detailEl = $('kurultaiForecastDetail');
  const warningEl = $('kurultaiForecastWarning');

  if (!totalSeats || !standings.length) {
    if (verdictEl) verdictEl.textContent = 'PROJECTION UNAVAILABLE';
    if (detailEl) detailEl.textContent = 'Kengash seat distribution is unavailable.';
    if (warningEl) {
      warningEl.hidden = false;
      warningEl.textContent = 'The current scenario does not contain enough parliamentary seat data to estimate the result.';
    }
    if (supportEl) supportEl.innerHTML = '<span class="kurultai-dossier-ideology-empty">No Kengash ideology data.</span>';
    if (opposeEl) opposeEl.innerHTML = '<span class="kurultai-dossier-ideology-empty">No Kengash ideology data.</span>';
    return;
  }

  const projection = calculateAnticipatoryKengash(standings, pending);
  const totals = projection.totalVotes;
  const pct = (value) => totalSeats ? (value / totalSeats * 100) : 0;
  const forPct = pct(totals.for);
  const againstPct = pct(totals.against);
  const abstainPct = pct(totals.abstain);
  const likelyToPass = totals.for >= majority;
  const leadingSide = forPct >= againstPct ? 'FOR' : 'AGAINST';
  const leadingPct = Math.max(forPct, againstPct);

  if (verdictEl) {
    verdictEl.textContent = `${leadingPct.toFixed(1)}% ${leadingSide} · ${likelyToPass ? 'LIKELY TO PASS' : 'LIKELY TO FAIL'}`;
    verdictEl.className = `kurultai-dossier-prediction-result ${likelyToPass ? 'is-pass' : 'is-fail'}`;
  }
  if (detailEl) {
    detailEl.textContent = `${totals.for} FOR · ${totals.against} AGAINST · ${totals.abstain} ABSTAIN  |  ${majority} votes required`;
  }
  if (warningEl) {
    warningEl.hidden = likelyToPass;
    warningEl.textContent = `WARNING: This proposal is currently projected to receive ${totals.for} votes in favour. It needs ${majority} votes to pass Kengash. The forecast may change as Kurultai members vote.`;
  }

  // Show ideology names, their stance on the proposed option, and the share
  // of Kengash seats represented by parties carrying that ideology.
  const ideologyReach = new Map();
  projection.parties.forEach((party) => {
    (party.ideologyInfluences || []).forEach((influence) => {
      if (!influence || !influence.id || !influence.name || !influence.score) return;
      if (!ideologyReach.has(influence.id)) {
        ideologyReach.set(influence.id, {
          id: influence.id,
          name: influence.name,
          score: influence.score,
          seats: 0
        });
      }
      const item = ideologyReach.get(influence.id);
      // Each ideology is counted once per party, weighted by that party's seats.
      if (item._countedParties?.has(party.partyId)) return;
      item._countedParties ||= new Set();
      item._countedParties.add(party.partyId);
      item.seats += Number(party.seats) || 0;
      if (Math.abs(influence.score) > Math.abs(item.score)) item.score = influence.score;
    });
  });

  const supportItems = [...ideologyReach.values()]
    .filter((item) => item.score > 0)
    .sort((a, b) => b.seats - a.seats || b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, 4);
  const opposeItems = [...ideologyReach.values()]
    .filter((item) => item.score < 0)
    .sort((a, b) => b.seats - a.seats || a.score - b.score || a.name.localeCompare(b.name))
    .slice(0, 4);

  const stanceText = (score) => Math.abs(score) >= 2
    ? (score > 0 ? 'Strongly Endorses' : 'Strongly Opposes')
    : (score > 0 ? 'Endorses' : 'Opposes');

  const renderItems = (items) => items.length
    ? items.map((item) => {
        const share = (item.seats / totalSeats * 100).toFixed(1);
        const fullIdeologyName = escapeHtml(item.name);
        return `<button type="button" class="kurultai-dossier-ideology-item"
          data-ideology-id="${escapeHtml(item.id)}"
          aria-label="${fullIdeologyName}: ${stanceText(item.score)}, represented in ${share}% of Kengash">
          <span class="kurultai-dossier-ideology-name">${fullIdeologyName}</span>
          <span class="kurultai-dossier-ideology-stance">${stanceText(item.score)}</span>
          <strong class="kurultai-dossier-ideology-share">${share}% <small>OF KENGASH</small></strong>
        </button>`;
      }).join('')
    : '<span class="kurultai-dossier-ideology-empty">No strong ideological position recorded.</span>';

  if (supportEl) supportEl.innerHTML = renderItems(supportItems);
  if (opposeEl) opposeEl.innerHTML = renderItems(opposeItems);
}
function renderKurultaiVoting() {
  const pending = state.data?.pendingLaw;
  const active = Boolean(pending && pending.catId && pending.targetOptId);
  const inactive = $('kurultaiVoteInactive');
  const activeBox = $('kurultaiVoteActive');
  if (inactive) inactive.hidden = active;
  if (activeBox) activeBox.hidden = !active;
  if (!active) return;

  const category = state.data?.laws?.[pending.catId];
  const categoryName = category ? pick(category, 'name') : pending.catId;
  const option = category?.options?.[pending.targetOptId];
  const optionName = getLawOptionLabel(pending.catId, pending.targetOptId);
  const stage = pending.stage === 'kengash' ? 'Kengash stage' : 'Kurultai stage';
  const statusMap = {
    kurultai_open: 'Voting open',
    kurultai_voting: 'Voting open',
    kengash_open: 'Kengash voting open',
    passed: 'Passed',
    declined: 'Declined'
  };
  const isOpen = ['kurultai_open', 'kurultai_voting'].includes(pending.status) && pending.stage !== 'kengash';
  const member = getCurrentKurultaiMember();
  const myVote = member ? pending.kurultaiVotes?.[member.id] : null;

  if ($('kurultaiVoteCategory')) $('kurultaiVoteCategory').textContent = categoryName;
  if ($('kurultaiVoteTitle')) $('kurultaiVoteTitle').textContent = optionName;
  if ($('kurultaiVoteIcon')) $('kurultaiVoteIcon').textContent = option?.icon || category?.icon || '⚖';
  const proposerParty = (state.data?.parties || []).find((party) => party.id === pending.proposingPartyId);
  if ($('kurultaiVoteProposer')) $('kurultaiVoteProposer').textContent = pending.proposedBy || 'Not specified';
  if ($('kurultaiVoteProposingParty')) {
    const partyNode = $('kurultaiVoteProposingParty');
    partyNode.hidden = !proposerParty;
    const fullPartyName = proposerParty ? (pick(proposerParty, 'name') || pick(proposerParty, 'shortName')) : '';
    partyNode.textContent = proposerParty ? (pick(proposerParty, 'shortName') || fullPartyName) : '';
    partyNode.title = fullPartyName;
    partyNode.setAttribute('aria-label', fullPartyName ? `Proposing party: ${fullPartyName}` : 'No proposing party');
    partyNode.dataset.tooltip = fullPartyName;
    partyNode.tabIndex = proposerParty ? 0 : -1;
    partyNode.style.setProperty('--proposer-party-color', proposerParty?.color || '#D4AF6A');
  }
  if ($('kurultaiVoteDescription')) {
    const desc = option ? pick(option, 'desc') : '';
    $('kurultaiVoteDescription').textContent = typeof desc === 'string' && desc ? desc : 'Review the proposal and cast your ballot.';
  }
  const currentLawId = getActiveLawId(pending.catId);
  const currentLawOption = category?.options?.[currentLawId];
  if ($('kurultaiCurrentLawName')) {
    $('kurultaiCurrentLawName').textContent = currentLawId
      ? getLawOptionLabel(pending.catId, currentLawId)
      : 'No current law recorded';
  }
  if ($('kurultaiCurrentLawDescription')) {
    const currentDescription = currentLawOption ? pick(currentLawOption, 'desc') : '';
    $('kurultaiCurrentLawDescription').textContent = typeof currentDescription === 'string' && currentDescription
      ? currentDescription
      : 'The currently enacted option in this law category.';
  }
  renderKurultaiKengashForecast(pending);
  if ($('kurultaiVoteReactions')) {
    $('kurultaiVoteReactions').innerHTML = renderReactionChipsHtml(pending.catId, pending.targetOptId);
  }
  if ($('kurultaiVoteStage')) $('kurultaiVoteStage').textContent = stage;
  if ($('kurultaiVoteStatus')) {
    const statusEl = $('kurultaiVoteStatus');
    statusEl.textContent = statusMap[pending.status] || (pending.status || 'Pending');
    statusEl.className = `kurultai-vote-status kurultai-dossier-status ${isOpen ? 'is-open' : pending.status === 'passed' ? 'is-passed' : pending.status === 'declined' ? 'is-declined' : 'is-closed'}`;
  }
  const choices = $('kurultaiVoteChoices');
  if (choices) choices.hidden = !isOpen;
  document.querySelectorAll('[data-kurultai-vote]').forEach((btn) => {
    btn.disabled = !isOpen;
    btn.classList.toggle('is-selected', btn.dataset.kurultaiVote === myVote);
  });
  const ballot = $('kurultaiCurrentBallot');
  if (ballot) ballot.textContent = myVote
    ? `Your current ballot: ${myVote.charAt(0).toUpperCase()}${myVote.slice(1)}${isOpen ? ' · You may change it while voting remains open.' : ''}`
    : (isOpen ? 'You have not voted yet.' : 'No ballot was recorded from your account.');
}

async function submitKurultaiVote(vote) {
  const member = getCurrentKurultaiMember();
  const pb = getPocketBaseClient();
  const feedback = $('kurultaiVoteFeedback');
  const setFeedback = (message, error = false) => {
    if (!feedback) return;
    feedback.textContent = message;
    feedback.hidden = !message;
    feedback.classList.toggle('is-error', error);
  };
  if (!member || !pb || !state.lobbyRecord?.id) {
    setFeedback('Please log in to vote.', true);
    return;
  }
  if (!['for', 'against', 'abstain'].includes(vote)) return;
  const buttons = [...document.querySelectorAll('[data-kurultai-vote]')];
  buttons.forEach((button) => { button.disabled = true; });
  setFeedback('Submitting your ballot…');
  try {
    const response = await fetch(`${PB_URL}/api/kurultai/vote`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': pb.authStore.token
      },
      body: JSON.stringify({ lobbyId: state.lobbyRecord.id, vote })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || `Vote failed (${response.status}).`);
    const pending = state.data?.pendingLaw;
    if (pending) {
      pending.kurultaiVotes = pending.kurultaiVotes || {};
      pending.kurultaiVotes[member.id] = vote;
    }
    setFeedback('Your vote has been submitted.');
    renderKurultaiVoting();
    renderKurultai();
  } catch (error) {
    setFeedback(error?.message || 'Could not submit your vote.', true);
    renderKurultaiVoting();
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
    renderKurultaiVoting();
    renderKurultai();
  }
}

function bindKurultaiChartEvents(card) {
  if (!card || card.dataset.bound) return;
  card.dataset.bound = '1';

  const tooltip = $('kurultaiTooltip');
  const highlight = (partyId) => {
    card.classList.toggle('has-highlight', Boolean(partyId));
    card.querySelectorAll('[data-party-id]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.partyId === partyId);
    });
  };

  card.addEventListener('pointerover', (e) => {
    const seat = e.target.closest('[data-member-id]');
    const partyEl = e.target.closest('[data-party-id]');
    highlight(partyEl?.dataset.partyId || null);

    if (!tooltip) return;
    if (seat) {
      const m = state.kurultaiMemberById.get(seat.dataset.memberId);
      if (!m) return;
      const party = getParty(m.party_id);
      const ideo = getIdeology(m.ideology_id);
      const tg = m.telegram ? `@${normalizeTelegram(m.telegram)}` : '';
      const pending = state.data?.pendingLaw;
      const rawVote = pending?.kurultaiVotes?.[m.id];
      const voteValue = getKurultaiVoteValue(rawVote);
      const voteLabels = { for: 'For', against: 'Against', abstain: 'Abstained' };
      const currentVote = voteLabels[voteValue] || 'Not voted';
      tooltip.hidden = false;
      tooltip.innerHTML = `
        <span class="tip-name">${escapeHtml(m.name)}</span>
        <span class="tip-lead"><span class="swatch" style="background:${escapeHtml(party?.color || '#737373')}"></span>${escapeHtml(party ? pick(party, 'name') : m.party_id)}</span>
        ${ideo ? `<span class="tip-hint">${escapeHtml(ideo.icon || '◆')} ${escapeHtml(pick(ideo, 'name'))}</span>` : ''}
        <span class="tip-hint vote-indicator vote-${String(voteValue || 'none').toLowerCase()}">
  Current vote: ${escapeHtml(currentVote)}
</span>
        ${tg ? `<span class="tip-hint">${escapeHtml(tg)}</span>` : ''}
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
}

function renderKurultai() {
  renderKurultaiVoting();
  syncKurultaiAuthUI();
  const card = $('kurultaiCard');
  const hemiSvg = $('kurultaiHemicycle');
  const list = $('kurultaiList');
  const stats = $('kurultaiStats');
  const emptyMsg = $('kurultaiEmptyMsg');
  if (!card || !hemiSvg || !list || !state.lobbyRecord?.id) return;

  bindKurultaiChartEvents(card);

  // Cluster seats by party, then ideology, then name
  const members = [...(state.kurultaiMembers || [])].sort((a, b) =>
    String(a.party_id).localeCompare(String(b.party_id)) ||
    String(a.ideology_id).localeCompare(String(b.ideology_id)) ||
    String(a.name).localeCompare(String(b.name))
  );
  state.kurultaiMemberById = new Map(members.map((m) => [m.id, m]));

  const totalSeats = members.length;
  const majority = totalSeats > 0 ? Math.floor(totalSeats / 2) + 1 : 0;

  if (stats) {
    stats.innerHTML = totalSeats
      ? `<span class="parliament-stat-pill">${escapeHtml(t('totalSeats', { count: totalSeats }))}</span>
         <span class="parliament-stat-pill parliament-stat-pill--outline">${escapeHtml(t('majorityNeeded', { count: majority }))}</span>`
      : '';
  }

  if (!totalSeats) {
    hemiSvg.innerHTML = '';
    list.innerHTML = '';
    if (emptyMsg) emptyMsg.hidden = false;
    return;
  }
  if (emptyMsg) emptyMsg.hidden = true;

  // In Voting view, replace party colours with each member's submitted ballot colour.
  const pendingVote = state.data?.pendingLaw;
  const hasActiveBallot = Boolean(pendingVote?.catId && pendingVote?.targetOptId);
  const voteColors = { for: '#299B68', against: '#D64B4B', abstain: '#D5A33B', none: '#777777' };

  // Reuse Kengash hemicycle generator
  const { dots, dotR, cx, cy } = buildHemicycleDots(totalSeats);
  const circles = dots
    .map((pt, idx) => {
      const m = members[idx];
      if (!m) return '';
      const party = getParty(m.party_id);
      const vote = getKurultaiVoteValue(pendingVote?.kurultaiVotes?.[m.id]);
      const showVoteColor = hasActiveBallot;
      const seatColor = showVoteColor ? voteColors[vote || 'none'] : (party?.color || '#737373');
      const voteClass = showVoteColor ? ` is-vote-seat vote-${vote || 'none'}` : '';
      return `<circle class="hemicycle-seat${voteClass}" cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${dotR.toFixed(1)}" fill="${escapeHtml(seatColor)}" data-vote="${escapeHtml(vote || 'none')}" data-party-id="${escapeHtml(m.party_id)}" data-member-id="${escapeHtml(m.id)}" />`;
    })
    .join('');

  hemiSvg.innerHTML = `${circles}<text class="hemicycle-total" x="${cx}" y="${cy - 2}">${totalSeats}</text>`;

  // Party breakdown with player names + @telegram
  const byParty = new Map();
  members.forEach((m) => {
    const party = getParty(m.party_id);
    if (!byParty.has(m.party_id)) {
      byParty.set(m.party_id, {
        partyId: m.party_id,
        name: party ? pick(party, 'name') : m.party_id,
        shortName: party ? pick(party, 'shortName') : '',
        color: party?.color || '#737373',
        members: []
      });
    }
    byParty.get(m.party_id).members.push(m);
  });

  const standings = [...byParty.values()].sort((a, b) => b.members.length - a.members.length);
  list.innerHTML = standings
    .map((s) => {
      const pct = ((s.members.length / totalSeats) * 100).toFixed(1);
      const roster = s.members
        .map((m) => (m.telegram ? `${m.name} (@${normalizeTelegram(m.telegram)})` : m.name))
        .join(', ');
      return `
        <li class="parliament-row" tabindex="0" data-party-id="${escapeHtml(s.partyId)}">
          <div class="parliament-row-head">
            <span class="bar-name">
              <span class="swatch" style="background:${escapeHtml(s.color)}"></span>
              <span>${escapeHtml(s.name)}</span>
              ${s.shortName ? `<span class="bar-short">${escapeHtml(s.shortName)}</span>` : ''}
            </span>
            <span class="parliament-row-seats">${s.members.length} <small>(${pct}%)</small></span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${pct}%;background:${escapeHtml(s.color)}"></div>
          </div>
          <p class="parliament-row-regions">${escapeHtml(roster)}</p>
        </li>`;
    })
    .join('');
}

function renderKurultaiRatings() {
  const root = $('kurultaiRatingsList');
  const modeSelect = $('kurultaiRatingsMode');
  if (!root || !modeSelect) return;

  // Public display deliberately never renders administrator names, IDs, or comments.
  const mode = modeSelect.value || 'average';
  const ratings = state.kurultaiRatings || [];
  const members = state.kurultaiMembers || [];

  if (!members.length) {
    root.innerHTML = '<p class="kurultai-rating-empty">No registered players in this room yet.</p>';
    return;
  }

  const byMember = new Map();
  ratings.forEach((rating) => {
    if (!byMember.has(rating.member)) byMember.set(rating.member, []);
    byMember.get(rating.member).push(rating);
  });

  const html = members.map((member) => {
    const playerRatings = byMember.get(member.id) || [];
    const scores = playerRatings
      .map((rating) => Number(rating.score))
      .filter((score) => Number.isFinite(score) && score >= 0 && score <= 10);

    let body;
    if (!scores.length) {
      body = '<div class="kurultai-rating-sub">No ratings submitted yet</div>';
    } else if (mode === 'average') {
      const average = scores.reduce((sum, score) => sum + score, 0) / scores.length;
      body = `<div class="kurultai-rating-player-head">
        <span class="kurultai-rating-sub">${scores.length} anonymous rating${scores.length === 1 ? '' : 's'}</span>
        <span class="kurultai-rating-value">${average.toFixed(1)} / 10</span>
      </div>`;
    } else {
      const scoreList = scores.map((score) => score.toFixed(1)).join(' <span aria-hidden="true">·</span> ');
      body = `<div class="kurultai-rating-all-scores">
        <span class="kurultai-rating-sub">${scores.length} anonymous rating${scores.length === 1 ? '' : 's'}</span>
        <strong class="kurultai-rating-value">${scoreList} <span class="kurultai-rating-out-of">/ 10</span></strong>
      </div>`;
    }

    return `<article class="kurultai-rating-player">
      <div class="kurultai-rating-player-head">
        <span class="kurultai-rating-player-name">${escapeHtml(member.name || 'Unnamed player')}</span>
      </div>
      ${body}
    </article>`;
  }).join('');

  root.innerHTML = html || '<p class="kurultai-rating-empty">No ratings available.</p>';
}

async function fetchKurultaiRatings() {
  if (!state.lobbyRecord?.id) {
    state.kurultaiRatings = [];
    renderKurultaiRatings();
    return;
  }
  try {
    const filter = `lobby="${state.lobbyRecord.id}"`;
    const url = `${PB_URL}/api/collections/kurultai_ratings/records?filter=${encodeURIComponent(filter)}&sort=-updated&perPage=500`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`PocketBase HTTP ${res.status}`);
    const data = await res.json();
    state.kurultaiRatings = data.items || [];
    renderKurultaiRatings();
  } catch (error) {
    console.error('Could not load Kurultai player ratings:', error);
    const root = $('kurultaiRatingsList');
    if (root) root.innerHTML = '<p class="kurultai-rating-empty">Player ratings are temporarily unavailable.</p>';
  }
}

async function fetchKurultaiMembers() {
  if (!state.lobbyRecord?.id) {
    state.kurultaiMembers = [];
    renderKurultai();
    return;
  }

  const url = `${PB_URL}/api/kurultai/roster?lobbyId=${encodeURIComponent(state.lobbyRecord.id)}`;

  try {
    const res = await fetch(url);

    if (!res.ok) {
      console.error("Failed to load Kurultai roster:", res.status);
      return;
    }

    const data = await res.json();

    state.kurultaiMembers = data.members || [];

    console.log("Kurultai members loaded:", state.kurultaiMembers.length);

    renderKurultai();
    await fetchKurultaiRatings();
  } catch (error) {
    console.error("Kurultai roster error:", error);
  }
}

function startKurultaiSync() {
  if (!state.lobbyRecord?.id) return;
  const pb = getPocketBaseClient();
  if (pb) {
    pb.collection('kurultai_members')
      .subscribe('*', (e) => {
        if (e.record?.lobby === state.lobbyRecord?.id) {
          fetchKurultaiMembers();
        }
      })
      .then((unsub) => {
        state.unsubscribeKurultai = unsub;
      })
      .catch(() => {});
  }
  if (pb) {
    pb.collection('kurultai_ratings')
      .subscribe('*', (e) => {
        if (e.record?.lobby === state.lobbyRecord?.id) fetchKurultaiRatings();
      })
      .catch(() => {});
  }
}

function bindKurultaiAuthEvents() {
  if ($('kurultaiRatingsMode') && !$('kurultaiRatingsMode').dataset.bound) {
    $('kurultaiRatingsMode').dataset.bound = '1';
    $('kurultaiRatingsMode').addEventListener('change', renderKurultaiRatings);
  }
  document.querySelectorAll('[data-kurultai-vote]').forEach((btn) => {
    btn.addEventListener('click', () => submitKurultaiVote(btn.dataset.kurultaiVote));
  });
  if ($('kurultaiChooseRoomBtn')) {
    $('kurultaiChooseRoomBtn').addEventListener('click', openRoomPickerModal);
  }

  document.querySelectorAll('[data-kurultai-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.kurultaiTab;
      document.querySelectorAll('[data-kurultai-tab]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.kurultaiTab === tab);
      });
      if ($('kurultaiRegisterForm')) $('kurultaiRegisterForm').hidden = tab !== 'register';
      if ($('kurultaiLoginForm')) $('kurultaiLoginForm').hidden = tab !== 'login';
      showKurultaiFeedback('');
    });
  });

  if ($('kurultaiRegisterForm')) {
    $('kurultaiRegisterForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!state.lobbyRecord?.id) return;
      const pb = getPocketBaseClient();
      if (!pb) return;

      const name = $('kurultaiRegName').value.trim();
      const telegram = normalizeTelegram($('kurultaiRegTelegram').value);
      const password = $('kurultaiRegPassword').value;
      const party_id = $('kurultaiRegParty').value;
      const ideology_id = $('kurultaiRegIdeology').value;
      const username = buildKurultaiUsername(state.lobbySlug, name);

      try {
        await pb.collection('kurultai_members').create({
          username,
          password,
          passwordConfirm: password,
          name,
          telegram,
          party_id,
          ideology_id,
          lobby: state.lobbyRecord.id
        });
        await pb.collection('kurultai_members').authWithPassword(username, password);
        showKurultaiFeedback(t('kurultaiRegisteredMsg'));
        await fetchKurultaiMembers();
      } catch (err) {
        showKurultaiFeedback(err?.message || 'Registration failed.', true);
      }
    });
  }

  if ($('kurultaiLoginForm')) {
    $('kurultaiLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!state.lobbyRecord?.id) return;
      const pb = getPocketBaseClient();
      if (!pb) return;

      const name = $('kurultaiLoginName').value.trim();
      const password = $('kurultaiLoginPassword').value;
      const username = buildKurultaiUsername(state.lobbySlug, name);

      try {
        await pb.collection('kurultai_members').authWithPassword(username, password);
        showKurultaiFeedback('');
        syncKurultaiAuthUI();
      } catch (err) {
        showKurultaiFeedback(err?.message || 'Invalid name or password.', true);
      }
    });
  }

  if ($('kurultaiUpdateForm')) {
    $('kurultaiUpdateForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const member = getCurrentKurultaiMember();
      const pb = getPocketBaseClient();
      if (!member || !pb) return;

      try {
        await pb.collection('kurultai_members').update(member.id, {
          party_id: $('kurultaiUpdateParty').value,
          ideology_id: $('kurultaiUpdateIdeology').value,
          telegram: normalizeTelegram($('kurultaiUpdateTelegram').value)
        });
        showKurultaiFeedback(t('kurultaiSavedMsg'));
        await fetchKurultaiMembers();
      } catch (err) {
        showKurultaiFeedback(err?.message || 'Update failed.', true);
      }
    });
  }

  if ($('kurultaiLogoutBtn')) {
    $('kurultaiLogoutBtn').addEventListener('click', () => {
      getPocketBaseClient()?.authStore.clear();
      showKurultaiFeedback('');
      syncKurultaiAuthUI();
    });
  }

  if ($('kurultaiDeleteSeatBtn')) {
    $('kurultaiDeleteSeatBtn').addEventListener('click', async () => {
      const member = getCurrentKurultaiMember();
      const pb = getPocketBaseClient();
      if (!member || !pb || !window.confirm(t('kurultaiResignConfirm'))) return;

      try {
        await pb.collection('kurultai_members').delete(member.id);
        pb.authStore.clear();
        showKurultaiFeedback('');
        await fetchKurultaiMembers();
      } catch (err) {
        showKurultaiFeedback(err?.message || 'Could not remove seat.', true);
      }
    });
  }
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

    path.onpointermove = (e) => {
      if (!tooltip || tooltip.hidden) return;
      const stage = path.closest('.map-stage') || path.closest('.map-card');
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      tooltip.style.left = `${e.clientX - rect.left + 14}px`;
      tooltip.style.top = `${e.clientY - rect.top + 14}px`;
    };

    path.onpointerleave = () => {
      if (hoverOutline) {
        hoverOutline.classList.remove('is-visible');
        hoverOutline.setAttribute('d', '');
      }
      if (tooltip) tooltip.hidden = true;
    };

    path.onclick = () => selectState(stateId);
    path.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectState(stateId);
      }
    };
  });
  renderOccupationOutlines();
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

  const enactedLawsByPartyMap = {};
  Object.entries(state.data?.lawSponsors || {}).forEach(([catId, partyId]) => {
    if (!partyId) return;
    const cat = state.data?.laws?.[catId];
    const activeId = getActiveLawId(catId);
    const activeOpt = activeId ? cat?.options?.[activeId] : null;
    if (!cat || !activeOpt) return;
    enactedLawsByPartyMap[partyId] = enactedLawsByPartyMap[partyId] || [];
    enactedLawsByPartyMap[partyId].push({
      catId,
      catName: pick(cat, 'name'),
      lawName: pick(activeOpt, 'name'),
      icon: activeOpt.icon || cat.icon || '⚖'
    });
  });


  const renderCard = (p) => {
    const led = statesLedMap[p.id] || [];
    const ideology = pick(p, 'ideology');
    const ideologyObjs = getPartyIdeologyIds(p)
      .map((id) => getIdeology(id))
      .filter(Boolean);

    // Static party label: always stays beside the party abbreviation.
    const ideologyHtml = ideology
      ? `<span class="ideology-tag">${escapeHtml(ideology)}</span>`
      : '';

    // Dynamic individual ideologies: shown separately above the voter-base section.
    const individualIdeologiesHtml = ideologyObjs.length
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

    const partyLaws = enactedLawsByPartyMap[p.id] || [];
    const enactedLawsHtml = partyLaws.length
      ? `<div class="party-voter-base" style="margin-top:8px;">
           <span class="party-vb-label">${escapeHtml(t('enactedLawsLabel'))}</span>
           <ul class="party-vb-list">
             ${partyLaws
        .map(
          (item) => `
                 <li class="party-vb-pill" style="cursor:pointer;" data-open-law-cat="${escapeHtml(item.catId)}" title="${escapeHtml(item.catName)}">
                   <span aria-hidden="true">${escapeHtml(item.icon)}</span>
                   <span>${escapeHtml(item.lawName)}</span>
                 </li>`
        )
        .join('')}
           </ul>
         </div>`
      : '';

    return `
      <article class="party-card" style="--accent:${escapeHtml(p.color)};--on-accent:${getContrastInk(p.color)}">
        <div class="party-top">
          <span class="party-badge">${escapeHtml(pick(p, 'shortName'))}</span>
          ${ideologyHtml}
        </div>
        <h3 class="party-name">${escapeHtml(pick(p, 'name'))}</h3>
        <p class="party-leader"><span class="label">${escapeHtml(t('leader'))}</span>${escapeHtml(pick(p, 'leader') || '—')}</p>
        <p class="party-desc">${escapeHtml(pick(p, 'description') || '')}</p>
        ${individualIdeologiesHtml}
        ${voterBaseHtml}
        ${enactedLawsHtml}
        <div class="party-foot">${strongholdText}</div>
      </article>`;
  };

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

function getPocketBaseClient() {
  if (!state.pb && typeof window.PocketBase === 'function') {
    state.pb = new window.PocketBase(PB_URL);
    state.pb.autoCancellation(false);
  }
  return state.pb;
}

function rerenderLiveGameState() {
  state.activeLaws = {};
  state.igIdeologyOverrides = {};
  state.partyIdeologyOverrides = {};
  applyLanguageUpdates();
}

function applyIncomingLobbyRecord(record) {
  if (!record) return;
  state.lobbyRecord = record;

  let parsedState = record.game_state;
  if (typeof parsedState === 'string') {
    try {
      parsedState = JSON.parse(parsedState);
    } catch (e) {
      console.error('Failed to parse game_state:', e);
    }
  }

  if (parsedState && parsedState.states) {
    const errBox = $('loadError');
    if (errBox) errBox.hidden = true;
    state.data = parsedState;
    rerenderLiveGameState();
  } else {
    renderSiteMeta();
  }
}

function startLiveRoomSync() {
  const record = state.lobbyRecord;
  if (!record?.id) return;

  const pb = getPocketBaseClient();
  if (pb) {
    pb.collection('lobbies')
      .subscribe(record.id, (e) => {
        if (e.action === 'update' && e.record) {
          applyIncomingLobbyRecord(e.record);
        }
      })
      .then((unsub) => {
        state.unsubscribeLobby = unsub;
      })
      .catch(() => { });
  }

  // Backup poll every 5s in case Brave/Cloudflare drops HTTP/3 QUIC on /api/realtime
  if (state.roomPollTimer) clearInterval(state.roomPollTimer);
  state.roomPollTimer = setInterval(async () => {
    if (!state.lobbyRecord?.id || document.hidden) return;
    try {
      const checkUrl = `${PB_URL}/api/collections/lobbies/records/${encodeURIComponent(state.lobbyRecord.id)}?fields=id,title,updated`;
      const res = await fetch(checkUrl);
      if (!res.ok) return;
      const meta = await res.json();
      if (meta.updated !== state.lobbyRecord.updated || meta.title !== state.lobbyRecord.title) {
        const fullRes = await fetch(`${PB_URL}/api/collections/lobbies/records/${encodeURIComponent(state.lobbyRecord.id)}`);
        if (fullRes.ok) {
          applyIncomingLobbyRecord(await fullRes.json());
        }
      }
    } catch (_) { }
  }, 1000);
}

async function loadInitialOrRoomData() {
  if (!state.lobbySlug) {
    const response = await fetch('data.json');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} while loading data.json`);
    }
    state.data = await response.json();
    return;
  }

  const safeSlug = state.lobbySlug.replace(/[^a-z0-9_-]/gi, '');
  const queryUrl = `${PB_URL}/api/collections/lobbies/records?filter=${encodeURIComponent(`slug="${safeSlug}"`)}&perPage=1`;
  const res = await fetch(queryUrl);
  if (!res.ok) {
    throw new Error(`PocketBase HTTP ${res.status} while loading room "${safeSlug}"`);
  }

  const payload = await res.json();
  const record = payload.items?.[0];
  if (!record) {
    throw new Error(`Room "${safeSlug}" was not found.`);
  }

  state.lobbyRecord = record;
  let parsedState = record.game_state;
  if (typeof parsedState === 'string') {
    try {
      parsedState = JSON.parse(parsedState);
    } catch (e) {
      console.error('Failed to parse game_state JSON string:', e);
    }
  }

  if (!parsedState || !parsedState.states) {
    const errBox = $('loadError');
    if (errBox) {
      errBox.hidden = false;
      errBox.textContent = t('draftRoomNotice');
    }
    state.data = { site: { siteTitle: "Ulug' Turkiston" }, states: {}, parties: [] };
  } else {
    state.data = parsedState;
  }
}


async function openRoomPickerModal() {
  const modal = $('roomPickerModal');
  const body = $('roomPickerBody');
  if (!modal || !body) return;

  modal.hidden = false;
  document.documentElement.classList.add('modal-open');

  const isDefault = !state.lobbySlug;
  const defaultCardHtml = `
    <a href="./" class="v3-law-slot" style="text-decoration:none;display:flex;margin-bottom:12px;${isDefault ? 'border-color:var(--accent, currentColor);' : ''}">
      <div class="v3-law-slot-body">
        <div class="v3-law-slot-top">
          <span class="v3-law-slot-cat">./data.json</span>
          ${isDefault ? `<span class="v3-law-slot-badge">${escapeHtml(t('enactedBadge'))}</span>` : ''}
        </div>
        <div class="v3-law-slot-name">${escapeHtml(t('defaultRoomTitle'))}</div>
        <div class="v3-law-slot-foot">
          <span class="v3-law-slot-hint">${escapeHtml(t('defaultRoomDesc'))}</span>
        </div>
      </div>
      <span class="v3-law-slot-chevron" aria-hidden="true">›</span>
    </a>`;

  body.innerHTML = `${defaultCardHtml}<p class="section-dek">${escapeHtml(t('loadingRooms'))}</p>`;

  try {
    const listUrl = `${PB_URL}/api/collections/lobbies/records?filter=${encodeURIComponent('is_active=true')}&sort=created`;
    const res = await fetch(listUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    const rooms = payload.items || [];

    if (!rooms.length) {
      body.innerHTML = `${defaultCardHtml}<p class="section-dek">${escapeHtml(t('noActiveRooms'))}</p>`;
      return;
    }

    const roomsHtml = rooms
      .map((r) => {
        const active = state.lobbySlug === r.slug;
        return `
          <a href="?lobby=${encodeURIComponent(r.slug)}" class="v3-law-slot" style="text-decoration:none;display:flex;margin-bottom:10px;${active ? 'border-color:var(--accent, currentColor);' : ''}">
            <div class="v3-law-slot-body">
              <div class="v3-law-slot-top">
                <span class="v3-law-slot-cat">${escapeHtml(r.slug)}</span>
                ${active ? `<span class="v3-law-slot-badge">${escapeHtml(t('enactedBadge'))}</span>` : ''}
              </div>
              <div class="v3-law-slot-name">${escapeHtml(r.title)}</div>
            </div>
            <span class="v3-law-slot-chevron" aria-hidden="true">›</span>
          </a>`;
      })
      .join('');

    body.innerHTML = `${defaultCardHtml}${roomsHtml}`;
  } catch (err) {
    console.error('Failed to list rooms:', err);
    body.innerHTML = `${defaultCardHtml}<p class="section-dek">${escapeHtml(t('roomLoadError'))}</p>`;
  }
}


function closeRoomPickerModal() {
  const modal = $('roomPickerModal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  if ($('ideologyModal')?.hidden !== false && $('lawInspectorModal')?.hidden !== false) {
    document.documentElement.classList.remove('modal-open');
  }
}

async function init() {
  initPageNavigation();
  initThemeSwitch();
  initLanguageSwitch();

  if ($('chooseRoomBtn')) {
    $('chooseRoomBtn').addEventListener('click', openRoomPickerModal);
  }
  if ($('roomPickerClose')) {
    $('roomPickerClose').addEventListener('click', closeRoomPickerModal);
  }
  if ($('roomPickerModal')) {
    $('roomPickerModal').addEventListener('click', (e) => {
      if (e.target === $('roomPickerModal')) closeRoomPickerModal();
    });
  }

  try {
    await loadInitialOrRoomData();

    initLanguageSwitch();
    startLiveRoomSync();
    bindKurultaiAuthEvents();
await fetchKurultaiMembers();
startKurultaiSync();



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

    document.addEventListener('click', (e) => {
      if (e.target.closest('#lawsGrid')) return;
      const lawTrigger = e.target.closest('[data-open-law-cat]');
      if (lawTrigger) {
        openLawCategoryModal(lawTrigger.dataset.openLawCat);
      }
    });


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
        if (item && item.dataset.alignParty !== state._hoverAlign) {
          state._hoverAlign = item.dataset.alignParty;
          renderPopulationAlignmentCharts(state._hoverAlign);
        }
      });

      legendEl.addEventListener('mouseleave', () => {
        state._hoverAlign = null;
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
    bindIdeologyTriggers($('kurultaiForecastSupportIdeologies'));
    bindIdeologyTriggers($('kurultaiForecastOpposeIdeologies'));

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
        closeRoomPickerModal();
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
      if (item && item.dataset.radicalStatus !== state._hoverRad) {
        state._hoverRad = item.dataset.radicalStatus;
        renderRadicalsChart(state._hoverRad);
      }
    });

    radicalsLegend.addEventListener('mouseleave', () => {
      state._hoverRad = null;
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

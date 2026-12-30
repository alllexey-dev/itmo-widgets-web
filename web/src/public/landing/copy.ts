import type { Lang } from '../site/i18n';

/**
 * Every string of the landing in both languages. The page itself has no text of its own, so a
 * new string needs both entries and the type checker says when one is missing. A no-break
 * space (U+00A0) keeps a short word with the next one; UI typography (dashes, «», arrows) is allowed here.
 */
export interface LandingCopy {
  hero: {
    token: string;
    /** Followed by the number of accounts. */
    users: string;
    usersTitle: string;
    title: string;
    pitch: string;
    otherWays: string;
    testflight: string;
    stars: string;
    starsTitle: string;
    downloadsTitle: string;
    telegram: string;
    note: string;
    platformLegend: string;
  };
  shots: {
    qr: string;
    sportMine: string;
    homeHero: string;
    home: string;
    widgets: string;
    schedule: string;
    subject: string;
    sport: string;
    route: string;
    friends: string;
    teacher: string;
    theme: string;
  };
  features: {
    title: string;
    today: [string, string];
    qr: [string, string];
    schedule: [string, string];
    recordbook: [string, string];
    sport: [string, string];
    map: [string, string];
    friends: [string, string];
    reviews: [string, string];
    themes: [string, string];
    more: [string, string];
    moreItems: { title: string; text: string }[];
    open: [string, string];
    repoText: string;
    starsTitle: string;
    channel: string;
    channelText: string;
  };
  tools: {
    title: string;
    lead: string;
    agent: {
      tagline: string;
      audience: string;
      points: string[];
      setup: string;
      link: string;
    };
    mcp: {
      tagline: string;
      audience: string;
      points: string[];
      setup: string;
      link: string;
    };
    web: string;
    webLink: string;
  };
  privacy: {
    title: string;
    facts: { title: string; text: string }[];
    policy: string;
    deletion: string;
  };
  download: {
    title: string;
    lead: string;
    android: string;
    androidNote: string;
    apk: string;
    iphone: string;
    iphoneTestflight: string;
    /** The TestFlight line while the app is not in the App Store. */
    iphoneTestflightOnly: string;
    /** The text around the AltStore link. */
    iphoneIpa: [before: string, after: string];
    ipa: string;
  };
}

const ru: LandingCopy = {
  hero: {
    users: 'Нас уже',
    usersTitle: 'Столько людей подключились к серверу ITMO.Widgets',
    token: 'Для студентов ИТМО · Android и iPhone',
    title: 'My ITMO, который вы заслужили',
    pitch:
      'Куда идти, сколько осталось до конца пары и что с баллами. Пропуск, запись на спорт и карта кампуса тоже здесь.',
    otherWays: 'Другие способы',
    testflight: 'TestFlight',
    stars: 'GitHub',
    starsTitle: 'Звёзды на GitHub',
    downloadsTitle: 'Скачивания с GitHub',
    telegram: 'Канал в Telegram',
    note: 'Неофициальное приложение. Вход через ITMO.ID, пароль приложение не видит.',
    platformLegend: 'Скриншоты с платформы',
  },
  shots: {
    qr: 'Пропуск: QR-код, имя, группа и ИСУ',
    sportMine: 'Спорт: баллы за семестр и записи',
    homeHero: 'Сегодня: пара, на которую идти, и день на линии времени',
    home: 'Сегодня: текущая пара, аудитория и время до конца',
    widgets: 'Виджеты: ближайшая пара и баллы за спорт',
    schedule: 'Расписание: неделя, текущая пара и следующие дни',
    subject: 'Баллы предмета: итог, лабораторные и контрольные',
    sport: 'Запись на спорт: поиск, фильтры и свободные места',
    route: 'Карта кампуса: маршрут по этажу до аудитории 2310',
    friends: 'Чьё расписание: где сейчас друзья',
    teacher: 'ИИ-сводка и отзывы о преподавателе',
    theme: 'Оформление: светлая и тёмная тема, цвет приложения',
  },
  features: {
    title: 'Чем пользуются каждый день',
    today: [
      'Сегодня и виджеты',
      'Какая пара идёт, в какой аудитории и сколько ещё сидеть. Приложение можно и не открывать: всё это есть в виджетах.',
    ],
    qr: ['QR-пропуск', 'В одно касание у турникета. Последний код работает и без сети.'],
    schedule: [
      'Расписание',
      'Лента на недели вперёд. Перенесли пару или сменили аудиторию — придёт уведомление.',
    ],
    recordbook: [
      'Баллы',
      'My ITMO, БАРС и таблица преподавателя в одном месте. Новая оценка приходит уведомлением.',
    ],
    sport: [
      'Спорт без охоты за местами',
      'Мест нет? Встаньте в очередь, и приложение запишет вас, когда место освободится. На любимое занятие автозапись ходит каждые две недели.',
    ],
    map: ['Карта кампуса', 'Планы этажей и маршрут до двери, даже если она в другом корпусе.'],
    friends: ['Друзья', 'Кто где сейчас и с кем вы на одной паре.'],
    reviews: [
      'Отзывы о преподавателях',
      'Отзывы студентов, по умолчанию анонимные, и короткая ИИ-сводка по ним.',
    ],
    themes: ['Свои цвета', 'Семь готовых, любой свой или как обои. На iPhone красятся виджеты.'],
    more: ['И ещё', 'То, за чем обычно лезут на сайты университета.'],
    moreItems: [
      { title: 'Брони', text: 'Аудитория или место в коворкинге прямо с карты' },
      { title: 'Заявки и справки', text: 'Подать и следить за статусом' },
      { title: 'Стипендия и оплата', text: 'Выплаты по месяцам и платежи за обучение' },
      { title: 'Общежитие', text: 'Договор, баланс и ближайший платёж' },
      { title: 'Материалы', text: 'Ссылки и чаты предметов' },
      { title: 'Календарь', text: 'Пары в календаре телефона или файлом .ics' },
      { title: 'Wi-Fi ИТМО', text: 'Логин и пароль от сети под рукой' },
      { title: 'Языки', text: 'Русский, English и русскій дореформенный' },
    ],
    open: [
      'Открытый код',
      'Приложение лежит на GitHub под MIT, там же релизы и issues. Новости выходят в Telegram-канале.',
    ],
    repoText: 'Код и релизы',
    starsTitle: 'Звёзды на GitHub',
    channel: '@itmowidgets',
    channelText: 'Новости и анонсы',
  },
  tools: {
    title: 'Агент и MCP-сервер',
    lead: 'Программы для своего компьютера или сервера. Подключаются по QR-коду: «Профиль → Устройства».',
    agent: {
      tagline: 'Автозапись на спорт и проверки без телефона',
      audience: 'Для тех, у кого есть всегда включённый ноутбук, NAS или сервер.',
      points: [
        'Записывает из очереди, как только освобождается место, даже если телефон не в сети.',
        'Если разрешите, замечает новые оценки и изменения в расписании и будит телефон.',
        'Токен ИТМО хранится только на вашей машине.',
      ],
      setup: 'Linux, macOS, Windows, FreeBSD или Docker.',
      link: 'Установка на GitHub',
    },
    mcp: {
      tagline: 'My ITMO и БАРС для ИИ-ассистентов',
      audience: 'Для Claude, Codex, Cursor и других MCP-клиентов.',
      points: [
        'Расписание, зачётка, баллы БАРС и физкультура по запросу вроде «какие пары завтра?»',
        'По умолчанию только читает. Любое изменение ждёт вашего подтверждения.',
      ],
      setup: 'Нужен Node.js 20 или новее.',
      link: 'itmo-mcp на GitHub',
    },
    web: 'Есть и веб-версия, но пока в ней немного.',
    webLink: 'Открыть веб-версию',
  },
  privacy: {
    title: 'Что с данными',
    facts: [
      {
        title: 'Пароль не нужен',
        text: 'Вы входите на официальной странице ITMO.ID. Пароль приложение не видит.',
      },
      {
        title: 'Данные на телефоне',
        text: 'Расписание, зачётка и пропуск грузятся с сайтов университета прямо на телефон.',
      },
      {
        title: 'Сервер, если нужен',
        text: 'Друзья, очереди и отзывы работают через сервер ITMO.Widgets. По умолчанию он выключен.',
      },
      {
        title: 'Без рекламы',
        text: 'Рекламы и сервисов аналитики нет. Аккаунт на сервере можно удалить.',
      },
    ],
    policy: 'Политика конфиденциальности',
    deletion: 'Как удалить аккаунт',
  },
  download: {
    title: 'Скачать',
    lead: 'Из магазина обновления придут сами.',
    android: 'Android 8.0 и новее',
    androidNote:
      'Нет Google Play? Есть APK: arm64 почти для всех телефонов, armv7 для совсем старых.',
    apk: 'APK на GitHub',
    iphone: 'iOS 26.1 и новее',
    iphoneTestflight: 'Бета-версии выходят в TestFlight.',
    iphoneTestflightOnly: 'В App Store приложения пока нет, только в TestFlight.',
    iphoneIpa: ['Файл .ipa ставится через ', ', пушей в такой сборке нет.'],
    ipa: '.ipa на GitHub',
  },
};

const en: LandingCopy = {
  hero: {
    users: 'Users so far:',
    usersTitle: 'This many people have connected to the ITMO.Widgets server',
    token: 'For ITMO students · Android and iPhone',
    title: 'The My ITMO you deserve',
    pitch:
      'Where to go, how long until class ends and how your points are doing. The pass, sport sign-up and the campus map are here too.',
    otherWays: 'Other ways',
    testflight: 'TestFlight',
    stars: 'GitHub',
    starsTitle: 'Stars on GitHub',
    downloadsTitle: 'Downloads from GitHub',
    telegram: 'Telegram channel',
    note: 'Unofficial app. You sign in through ITMO.ID, and the app never sees your password.',
    platformLegend: 'Screenshots from',
  },
  shots: {
    qr: 'Pass: QR code, name, group and ISU number',
    sportMine: 'Sport: points this term and sign-ups',
    homeHero: 'Today: the class to go to and the day on a timeline',
    home: 'Today: the current class, its room and time until it ends',
    widgets: 'Widgets: the next class and sport points',
    schedule: 'Schedule: the week, the current class and the days ahead',
    subject: 'Points of a subject: the total, labs and tests',
    sport: 'Sport sign-up: search, filters and free spots',
    route: 'Campus map: the route along the floor to room 2310',
    friends: 'Whose schedule: where friends are right now',
    teacher: 'AI summary and reviews of a teacher',
    theme: 'Appearance: light and dark theme, the colour of the app',
  },
  features: {
    title: 'What you use every day',
    today: [
      'Today and widgets',
      'Which class is on, where it is and how long is left. You can skip opening the app: it is all in the widgets.',
    ],
    qr: ['QR pass', 'One tap at the turnstile. The last code works offline too.'],
    schedule: [
      'Schedule',
      'A feed of the weeks ahead. If a class moves or changes rooms, you get a notification.',
    ],
    recordbook: [
      'Points',
      'My ITMO, BARS and the teacher’s spreadsheet in one place. A new grade arrives as a notification.',
    ],
    sport: [
      'Sport without hunting for spots',
      'No spots? Join the queue and the app books you when one frees up. Auto sign-up takes your favourite class every two weeks.',
    ],
    map: ['Campus map', 'Floor plans and a route to the door, even in another building.'],
    friends: ['Friends', 'Who is where right now and who shares your class.'],
    reviews: [
      'Teacher reviews',
      'Student reviews, anonymous by default, with a short AI summary of them.',
    ],
    themes: [
      'Your colours',
      'Seven presets, any of your own or your wallpaper’s. On iPhone they colour the widgets.',
    ],
    more: ['And more', 'The things you would otherwise dig for on university sites.'],
    moreItems: [
      { title: 'Room booking', text: 'A room or a coworking seat, right on the map' },
      { title: 'Requests', text: 'Order a certificate and follow its status' },
      { title: 'Scholarship and tuition', text: 'Payouts by month and tuition payments' },
      { title: 'Dormitory', text: 'Contract, balance and the next payment' },
      { title: 'Materials', text: 'Links and chats of your subjects' },
      { title: 'Calendar', text: 'Classes in your phone’s calendar or an .ics file' },
      { title: 'ITMO Wi-Fi', text: 'The network login and password at hand' },
      { title: 'Languages', text: 'Russian, English and pre-reform Russian' },
    ],
    open: [
      'Open source',
      'The app is on GitHub under the MIT license, with releases and issues. News goes to the Telegram channel.',
    ],
    repoText: 'Code and releases',
    starsTitle: 'Stars on GitHub',
    channel: '@itmowidgets',
    channelText: 'News and announcements',
  },
  tools: {
    title: 'Agent and MCP server',
    lead: 'Programs for your own computer or server. They connect with a QR code from “Профиль → Устройства” (Profile → Devices).',
    agent: {
      tagline: 'Sport auto sign-up and checks without your phone',
      audience: 'For anyone with a laptop, NAS or server that stays on.',
      points: [
        'Books you from the queue as soon as a spot frees up, even when your phone is offline.',
        'If you let it, it notices new grades and schedule changes and wakes your phone.',
        'Your ITMO token stays on your machine.',
      ],
      setup: 'Linux, macOS, Windows, FreeBSD or Docker.',
      link: 'Install guide on GitHub',
    },
    mcp: {
      tagline: 'My ITMO and BARS for AI assistants',
      audience: 'For Claude, Codex, Cursor and other MCP clients.',
      points: [
        'Schedule, record book, BARS points and PE on request, like “what classes do I have tomorrow?”',
        'Read-only by default. Any change waits for your confirmation.',
      ],
      setup: 'Needs Node.js 20 or newer.',
      link: 'itmo-mcp on GitHub',
    },
    web: 'There is also a web version, though not much is in it yet.',
    webLink: 'Open the web version',
  },
  privacy: {
    title: 'What happens to your data',
    facts: [
      {
        title: 'No password needed',
        text: 'You sign in on the official ITMO.ID page. The app never sees your password.',
      },
      {
        title: 'Data stays on the phone',
        text: 'Schedule, record book and pass load from university sites straight to your phone.',
      },
      {
        title: 'Server only if you want it',
        text: 'Friends, queues and reviews go through the ITMO.Widgets server. It is off by default.',
      },
      {
        title: 'No ads',
        text: 'No ads and no analytics services. You can delete your server account.',
      },
    ],
    policy: 'Privacy policy (in Russian)',
    deletion: 'How to delete your account (in Russian)',
  },
  download: {
    title: 'Download',
    lead: 'Updates come through the store.',
    android: 'Android 8.0 or newer',
    androidNote:
      'No Google Play? There is an APK: arm64 fits almost every phone, armv7 is for very old ones.',
    apk: 'APK on GitHub',
    iphone: 'iOS 26.1 or newer',
    iphoneTestflight: 'Beta builds come out in TestFlight.',
    iphoneTestflightOnly: 'The app is not in the App Store yet, only in TestFlight.',
    iphoneIpa: ['The .ipa installs with ', ' and gets no push notifications.'],
    ipa: '.ipa on GitHub',
  },
};

export const landingCopy: Record<Lang, LandingCopy> = { ru, en };

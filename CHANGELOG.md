# Changelog

Dates are production deploys; before 2026-10-02 they are commit dates.

## Unreleased

- The landing shows the app as it is in 2.4: whole phones in their real proportions instead of cropped screens, every tile in a colour of the app that matches it, a real home screen with widgets, and tiles for the campus map and the app's colours. What people open every day comes first, the smaller things are in one list. TestFlight left the first screen, the button is in the download section.
- The first screen says how many people have connected to ITMO.Widgets; the number is `GET /api/app/stats` of Backend. Without an answer the line is not there.
- Links to the site have a picture in messengers, in Russian and in English.
- The friends graph colours the eleven largest faculties instead of eight; fewer people are in the grey `Другие`.
- `/recap/2026/` is the page of `Год в ИТМО`, which the app opens from version 2.4 (alllexey-dev/ITMO.Widgets#901). The app hands it the student's year, the site knows nothing of it; in a browser the page says to open the app. The page is not indexed and nothing links to it.
- The page of `Год в ИТМО` speaks English when the app does: the app says its language, without it the page is Russian. Names of subjects, teachers and sports stay as ITMO has them.
- `Год в ИТМО` finds a room with a letter (1122а) on the plans and falls back to the bare number when the plan has none; the app names such rooms from version 2.4.2 (alllexey-dev/ITMO.Widgets#906).
- `Год в ИТМО` no longer stays black on old Android web views (seen on 113): they can lose the buffer of the first canvas before anything is drawn, and the page now notices and makes a new one. The app opens the page on such web views from version 2.4.3.
- The privacy policy describes `Год в ИТМО`: what the phone reads from My ITMO and from ITMO's own recap, that the year stays on the phone, and what the server counts from the data it already has. It also names the new address of the campus plans. The policy date moves to 24 December 2026. Goes out before the recap is shown to students.
- `Идеи` in the header and the footer of the landing opens the ideas board at `/ideas/`, on the site itself, instead of `fb.widgets.alllexey.dev`; the policy names the new address. Goes out together with the move of the board (alllexey-dev/ITMO.Widgets#890).
- The cabinet opened again in the same tab, after the map or the ideas board, shows its last data at once and refreshes it. The data stays in the tab for at most 10 minutes and only for the same sign-in; a sign-out in any tab ends it, and what staff see about other people is never kept. The privacy policy says so, its date moves to 23 December 2026.
- The profile says the right rule for staff: phone approval every 30 days, not 7.
- Кто видит in the profile has День рождения, `Друзья` or `Никто`, as in the app: until now it could be changed only there. The API snapshot is of Backend 1.27.1.
- `Карта` in the header and the footer of the landing opens the new map at `/map/`, with all six buildings, instead of `map.alllexey.dev` (alllexey-dev/ITMO.Widgets#891).
- The home page of the cabinet opens for people who connected an app to their account: it stayed empty on a connection type it did not know. Such a connection is `Приложение` there and in Устройства.
- The cabinet has the header of the site: the app icon, the menu of the web services from `GET /api/nav` and the account menu, which moved there from the bottom of the side navigation. The menu of the last answer is kept in the tab until a sign-out, so the header is there at once. Moving between services is a short transition with the header standing still. An older Backend without the route leaves only `Кабинет` in the menu (alllexey-dev/ITMO.Widgets#890).
- The landing links to the map and the ideas board and has `Войти` in the header.
- `web/frame` is the theme, the header and the transition as a package for the other web services.
- The privacy policy says that the menu of the site, with the name and the ISU number, is kept in the browser tab until a sign-out.
- Модерация: the row of `Все потоки` in a sheet comparison says `Известных студентов других потоков`: Backend no longer counts the author's own flows there, so a sheet of one large flow does not look like one of the whole subject.
- Сервисы (`/app/admin/services`, administrators): the web services of the site, who has a role in each, granting by ISU number and revoking; a form to add or change a service, with its secret shown once. Журнал names these changes. A signed-in browser asks once per tab for the `iw_sso` cookie that names the visitor to the services. Needs Backend with web services; with an older one the section says it could not load and nothing else changes (alllexey-dev/ITMO.Widgets#889).
- The privacy policy describes the `iw_sso` cookie of the site's services: what it is for, that a service gets the ISU number and the role but not the cookie, and that roles are stored by ISU number and deleted with the account. Goes out before the Backend with web services reaches production.
- Модерация: a link case lists the links of the subject that are already published, the same address first with `Тот же адрес`, so a repeat is easy to see. Needs Backend that sends `target.published`; without it the section is absent.
- Модерация: a published link or review can be taken down at any time: `Скрыть` on a resolved case, and next to each link of `Уже опубликовано по предмету` without leaving the case under review. `Вернуть` and `Отменить` bring it back. Needs Backend that takes `HIDE` on a resolved case and sends `caseId`; an older one refuses the first with an error and does not show the second.
- An open tab keeps itself fresh: what is on screen loads again every minute and on a return to the tab, without a spinner, and after a deploy the next move to another section picks up the new build. The case that opened by itself in the queue stays open while the list changes around it.
- The privacy policy names OpenAI as the company whose model writes the AI summaries of teacher reviews (was Google Gemini) and finds the score rule of a shared sheet (the policy still said Anthropic Claude). Goes out before Backend switches the summaries to Codex.
- ИИ-сводки: the card shows the model without the word Gemini, and the outcomes are `Лимит модели` and `Нет доступа к модели`: the provider is a Backend setting now.
- A moderator or an administrator confirms the sign-in on the phone every 30 days instead of 7. Needs Backend with `WEB_ADMIN_MAX_AGE` of 30 days.
- Статистика is redrawn. Daily charts show the 7-day average, the period before, weekends and an unfinished today; headlines say the total and how it changed. New: `Дней в неделю`, the mean row of retention, installs by version state, a week grid of wanted sport times, the queue over time. Gone: tiles that repeated the charts, the chart of three rolling windows, the device logins by day, rows of zeroes. `Автозапись сработала` no longer counts entries the user cancelled as failures.
- The privacy policy says that the sheet comparison starts when the link editor opens, for a clipboard address and a saved private link too, and that `Все потоки предмета` is estimated over the users whose uploaded schedule has the subject. It also names the 30 days of a moderator's sign-in. The policy date moves to 22 December 2026. Goes out before Backend and the app with this comparison.
- The privacy policy and account deletion page cover the new-account birthday default in Backend 1.25.0, sport retries, sheet checks before saving a link, automatic sheet settings sync and optional agent checks. Existing accounts keep their birthday settings.
- Модерация: a link revision shows how many people in its sheet match each flow, the audience size and Backend's verdict. The flow selector starts on the suggestion when the author could choose that flow. A moderator can change it before approving. Older revisions and Backend versions work without the comparison (alllexey-dev/ITMO.Widgets#731).

- Модерация: a public link whose revision lists the author's flows shows `Потоки на выбор` too, with no flow marked, and `Одобрить для одного потока` narrows it to one of them: only that flow sees it, an undo makes it public again. Needs Backend that takes `flowId` for an ALL revision (alllexey-dev/itmo-widgets-backend#91); an older Backend answers 400 and nothing changes.
- The policy and `/delete-account` describe birthdays: Backend stores the day and month of the ITMO.ID date of birth without the year, only friends see it and only after the owner chose `Друзья` in `Кто видит -> День рождения`, there is no birthday push, and it is deleted with the account. The policy date moves to 7 December 2026. Goes out before the Backend with birthdays (alllexey-dev/itmo-widgets-backend#88) reaches production.
- The iPhone app is in the App Store: `IS_IN_APP_STORE` is on. The landing shows the App Store button first and TestFlight as the secondary iPhone button, the iPhone card says beta builds come out in TestFlight, and the link pages (`/u`, `/sport`, `/pair`) offer App Store instead of TestFlight. Goes out when 2.3.8 is live in the store.
- The new app icon replaces the old one: the favicon, the logo in the header, on the sign-in page, in the cabinet and on the link pages, the preview image of shared links (`web/public/img/favicon.png`, `icon.webp`) and the README.
- `/delete-account` and the policy describe deleting the account in the app (`Настройки -> Сервер ITMO.Widgets -> Удалить аккаунт ITMO.Widgets`, a fresh ITMO.ID sign-in, immediate deletion, sign-out on the phone) next to the request by Telegram or e-mail, which stays for versions where that row opens the page and for people without the app. The policy date moves to 4 December 2026.
- Privacy policy and account deletion follow app 2.3.6 and Backend 1.21.0: sport booking attempt reports (what is stored, 30 days, deleted with the account), push notifications on iPhone through FCM and APNs, Firebase on iPhone among the Google libraries, moderation decisions in the push contents, the notification permission on iPhone, the wider daily counters, and "no analytics services" instead of "no third-party analytics" (also on the landing). The policy date moves to 2 December 2026.
- Пользователь: the `Свои агенты` switch is gone from `Доступ`, since self-hosted agents are open to every user. The card no longer reads `agentAccess` or calls `PUT /api/admin/users/{isu}/agent-access`; the audit log still names the old grant entries. Safe with every Backend; a Backend that still has the closed beta cannot be granted from here, so this goes out right before the Backend that opens agents (alllexey-dev/itmo-widgets-backend#84).
- Граф друзей (`/app/admin/graph`, administrators): the whole friendship network as a force-directed graph on a canvas. A dot is a person, larger with more friends; a line is a friendship, a dashed one with an arrow a pending request. Drag to move, wheel or pinch to zoom, drag a person to pull them, hover to see their circle, click to pick a person and click them again to open the user's card; a search by name or ISU brings a person to the middle; people nobody is linked to are hidden behind a switch; a user's card has `В графе друзей`. Needs Backend with `GET /api/admin/friends/graph` (alllexey-dev/itmo-widgets-backend#82); without it the page says the graph did not load.
- Граф друзей can colour the people: `Цвет точек` switches between `Без цвета`, `Факультеты` and `Курсы` (`color=faculty` or `color=course` in the address). The eight largest faculties have a colour each and the rest are `Другие`; courses 1 to 6 are an ordered scale; a person without a group is a hollow dot. Under a colouring the layout gathers the people of one faculty or course, with its name in the middle, and a legend counts each colour and lights its people on hover or click. The cards of the picked and the hovered person say where they study (`ФПИиКТ · 2 курс · P3212`). Needs Backend to send `group: {name, course, facultyShortName} | null` with every user of `GET /api/admin/friends/graph`; without it the switch is not shown and nothing changes.
- Граф друзей has `На весь экран`: the graph with its search, switches and legends fills the screen, the same button or Esc returns. Where the browser has no full screen for an element (iPhone) the page fills the viewport itself.
- iPhone links: `/.well-known/apple-app-site-association` on both hosts (JSON, no redirects, checked by `scripts/check-site.sh`) lets the iOS app open `/u/*`, `/sport/*` and `/pair` as Universal Links. The profile and sport link pages no longer say that iPhone links do not open, and every link page has an iPhone button: TestFlight while `IS_IN_APP_STORE` is off, App Store once it is on.
- The landing is in Russian and English: `/` and `/en/`, an RU/EN switch in the header, `lang`, title, description, Open Graph, `canonical` and `hreflang` per language. `lang.js` remembers the choice in `localStorage` and sends a visitor who chose English from `/` to `/en/`; without scripts the switch is two links.
- The landing copy is rewritten in both languages. Google Play and TestFlight are the main buttons (the App Store button waits behind `IS_IN_APP_STORE` until the app is published there); the APK and the .ipa from GitHub Releases are quiet links under them.
- GitHub and Telegram are on the first screen: pills with the live star count and release downloads (shields.io images) and the Telegram channel, plus an "Открытый код" tile in the feature grid that replaces "Устройства".
- A new "Агент и MCP-сервер" section says what itmo-widgets-agent and itmo-mcp give, for whom, and how to get them. The web version is no longer a call to action: one quiet link under that section, gone from the header and the download cards.
- The sign-in page no longer shows a code to compare with the phone: step 3 says to check that the app names this browser and confirm. The app's card names the browser and asks to approve only a QR on the user's own screen; the wire to Backend is unchanged, so the page works with every app version.
- Модерация: a link shown to one flow lists the flows its author could pick from, and `Одобрить для другого потока` approves it for another of them, with an optional note; the decision log names the flow. Needs Backend with link flow options; with an older Backend or app nothing changes.
- The landing follows the 2.3.0 release: the Google Play button is on (first screen, the Android card, link pages), the "бета" wording is gone, the APK and .ipa buttons open the latest GitHub release, and the iPhone card names AltStore only, since widgets do not work with SideStore and Sideloadly.
- The landing shows every screenshot for Android or for iPhone: a switch under the phones of the first screen changes the whole page. It works without JavaScript (radio buttons and `:has()`), and the iPhone frames are downloaded only after the switch.
- Landing screenshots are re-shot on the 2.3.0 app for both platforms (demo, 24 November 2026): the new day timeline, the widgets gallery with "Пара", picture avatars of the demo students. Google Play buttons have the Play icon.
- Устройства lists phones for reference only: «Отключить уведомления» is gone, since the web could only drop a phone's pushes while the app on it stayed signed in. A lost phone is signed out in the app on another phone, and Устройства and Профиль say so.
- Статистика → Обзор draws a 30-day line under Пользователи, Дружбы, Входы на сайт and Открытые заявки; Ждут места на спорт has none, since Backend keeps no daily count of waiting entries.
- Needs Backend with alllexey-dev/itmo-widgets-backend#67 on both hosts first; API types come from Backend c719ab1.
- Статистика draws every figure from Backend (`/api/admin/stats/*`, `/api/admin/system/sheet-rules`), with one period for the page (7, 30, 90, 365 days or all time); the examples are gone. People and retention are counted per account, installs apart.
- Модерация: «Отменить» for 10 minutes after a decision, in the toast and in the decision log, with the reason when Backend refuses; Ограничения search by name or the start of an ISU number; review rows name the teacher, closed rows show their outcome and who decided, a withdrawn case links to the case that withdrew it, a lifted restriction names who lifted it.
- Журнал filters by who, action, object and dates and names users and teachers; Пользователи filters by role and restrictions and marks restricted users; a user card links to their entries in Журнал.
- Главная: «Друзья сейчас» is one request for any number of friends; «Записи на спорт» and «Ошибки сервера» are real figures for administrators.
- Устройства: a phone turned off from the web or another phone says so with the date after a reload too; a phone that never turned notifications on says so.
- The privacy policy, dated 16 November 2026, names the calendar weeks in which an account used the server (kept while the account exists) and the daily counters without user data; the deletion page lists the weeks.

- The whole site is rebuilt from scratch on React 19 and the Astryx design system as one Vite app; Svelte, `@alllexey/ui` and the hand-written static pages are gone. The look is Astryx Neutral with the system font, light and dark by the system scheme.
- The landing is a short showcase: the slogan "My ITMO, который вы заслужили", downloads for Android and iPhone from GitHub Releases, Telegram as the news channel, a feature grid with screenshots. Every public page (landing, policy, account deletion, link pages) is prerendered and ships without JavaScript, except `link.js` on `/u/*` and `/sport/*`; the CSP is unchanged.
- The cabinet at `/app/` has a side navigation grouped by role (Моё, Модерация, Управление) and an account menu with Профиль, Устройства, the light, dark or system theme and sign-out. Ограничения and Статистика are pages of their own. All addresses of the previous cabinet still work.
- Статистика is organised by category (Обзор, Аудитория, Функции, Спорт, Отзывы и модерация, Сервер) with its own charts: a crosshair and a readout that glide between points, a legend that dims and hides series, a period switch that morphs the chart. Figures the Backend does not provide yet are drawn as examples marked «пример», for administrators only (`SHOW_EXAMPLES` turns them off); `web/docs/features/stats.md` lists what the Backend needs for each.
- A figure has one name everywhere it is shown (Главная, Статистика, Система, Отзывы, Журнал): «Входы на сайт», «Сбои» and «Частично» for sport runs, «Автозапись» and «Очередь на место» for sport queues, one set of key states.
- Модерация: only the decisions that fit a case are offered, each with what it does for the author and students; the key of a decision is written on its button and `H` only hides; resolved cases show their outcome; a third list, «Отозванные», holds cases closed without a decision; the action bar stays in view. Ограничения search by full ISU number only.
- Система has four tabs (Ключи, Версии, Спорт, Модерация); client and version statistics moved to Статистика → Аудитория, and Версии shows whom a new minimum or latest version affects as it is typed. Журнал names actions, objects and changed fields in the words of the forms.
- Спорт also lists the visitor's sections; Устройства removes an access with a confirmation instead of a switch and names the phone action by what it does, «Отключить уведомления».
- `npm run dev:demo` opens the cabinet signed in on invented data, with no Backend.
- Система -> Автозапись на спорт edits "Лимит автозаписи в месяц", one monthly auto-sign limit for every user (0 to 100, Backend default 10), saved and audited like the moderation rules; Журнал names the change "Лимит автозаписи". Needs Backend with `/api/admin/system/sport/settings`; its types are written by hand until that Backend reaches `master`.
- The privacy policy is dated 6 November 2026 and matches the 2.3 app and Backend: the iPhone app, ISU messages and the Wi-Fi password on the phone, the email and gender claims Backend keeps, install ids and client statistics, connected devices and their pairing, sport sections, "Посчитать с ИИ" with the sheet sent pseudonymised to Anthropic, the feedback site, the map mirror and the real Android and iOS permissions. The deletion page and the README name the 2.3 paths: Профиль -> Устройства -> Подключить устройство and Настройки -> Сервер ITMO.Widgets.
- The landing describes the 2.3 public beta: Android and iPhone, Сегодня, the Расписание feed, Зачётка sources, Спорт sections, the campus map, and a new "Ночь" step on Устройства with the web, itmo-widgets-agent and itmo-mcp. Downloads go to the Telegram channel and the GitHub Releases page; the iPhone notes (sideloading, no push, the agent) sit next to them. Screenshots are the 2.3 demo frames from Android and iPhone; the widget step shows the widget gallery instead of the 2.2 widget renders, which are gone.
- The web is a connected client of the account (ITMO.Widgets connected clients plan, Backend `docs/contracts/connections.md`): `/app/login` shows a QR with the browser's key and a six-digit code to compare, the phone approves it in Профиль -> Устройства -> Подключить устройство, and Backend sets the `iw_client` cookie. Staff routes with an approval older than 7 days show a QR to confirm on the phone instead of a new sign-in. `Выйти` revokes the connection. The alpha sign-in (8-character codes, `/app/login?code=`) and the session refresh are removed. Needs Backend with connections; API types come from Backend 97f6a74 (PR #58, not on `master` yet).
- Профиль -> Устройства (`/me/devices`) for a lost phone: connected browsers, agents and MCP servers with their access (narrowing only), disconnecting them, and signing out another phone's app from pushes. Scope texts come from Backend in the UI language.
- `@alllexey/ui` 0.5.0: density tokens and a rail whose menu button and items stay centred on short windows. The site keeps the default density; app sizes of controls, rows and cards follow the density tokens. On a user's page the "своя сборка" pill of a client keeps its own width.
- Client statistics (ITMO.Widgets ADR 0034): every request names the web build and the browser family and major version in `X-Client`. Система gains the "Клиенты" card (apps, site and agents over 30 days, official and custom builds apart), and a user's page lists their clients. API types come from Backend a6360df.
- Friend tiles on a person's page show the given name from Backend's `givenName`: Backend now names users «Фамилия Имя», so the first word of the name is the surname. Avatar initials follow that order.
- A user's devices show the platform the device registered with until it reports a build, so an iOS device is never labelled Android; a platform this web does not know shows as "Неизвестная платформа". The channels TestFlight and "Установлено вручную" (sideloaded iOS builds) have names. API types come from Backend 06bf4d1.
- `/pair` shows a page for device pairing links: open the link on the phone with ITMO.Widgets, scan the QR or paste the link into "Подключить устройство". The page never reads the link's fragment.
- "Открыть в приложении" on link pages keeps the link's query and fragment.
- Signing out with an expired session signs out instead of showing "Сессия истекла" and "Не удалось выйти".
- A section whose code is gone after a deploy reloads the page once; if it still does not load, it shows an error with "Повторить" instead of spinning forever.
- The app version editor on Система always offers Android and iOS.
- Dates on Система, Отзывы and Модерация use the shared format: a date in another year shows the year, and "использован ... назад" on keys covers the last week, older uses show the date.
- Removed support for Backend releases before 1.8.0 (the bare 403 lost session and the iOS version probe).
- `npm run dev` proxies `/api` to `API_TARGET` when it is set.
- Removed the unused GHCR delivery workflows; the README describes the real deploy, check and rollback.

## 2026-10-10

- Web sessions last 14 days idle and 60 days at most; staff actions with an old sign-in ask to sign in again and return to the page.
- Система shows the app versions in use over 7 or 30 days: devices per version and build with platform and channel, the beta share and devices of unknown version. The admin user page shows each device's build, channel and last report.
- Moved the web app to `@alllexey/ui` 0.4.0 and its shared components.
- The privacy policy is dated 10 October 2026 and describes the app version each request reports.

## 2026-10-07

- The web app at `/app/` is rebuilt in Svelte 5 on the shared `@alllexey/ui` design system: one cabinet with sections by role, the shared alllexey.dev theme, typed confirmation for destructive actions.
- Students get Главная, Друзья (requests, search, adding by ISU), a person's page with schedule, sport and friends, own sport queues and Профиль with privacy settings and sign-out.
- Staff get Модерация (one queue for links and reviews, diffs, decisions with reasons, keyboard shortcuts, restrictions), Пользователи, Статистика, Система (app versions per platform, keys, sport automation, moderation rules), Отзывы (sync, ISU check, AI summaries) and Журнал.
- Self-hosted Material Symbols, a strict CSP and Permissions-Policy.
- Landing and web design tokens come from one source; CI checks the web app and the site image on every PR.

## 2026-10-03

- The landing moved to the day-in-the-life layout and shares its style with every page.
- Rewrote the privacy policy and added the account deletion page.
- The web app is served at `/app/` on production.

## 2026-10-02

- Serve `assetlinks.json` and app-free pages for shared profile and sport links.

## 2026-09-29

- Admin: teacher reviews, service credentials, ISU check counters, AI summaries and the Gemini key, with audit entries.

## 2026-09-24

- The web app under `/app/`: sign-in with a QR code approved in the app, moderation, users, dashboard, sport, system, reviews sync and audit.
- The site container and server directory are named `itmowidgets-web`.

## 2026-09-20

- Landing page and privacy policy with demo screenshots.

# Users - `/admin/users`, administrator

Two pages of `src/app/features/users/`: the list of everybody who signed in and one user's card with
everything an administrator may see and change. The backend contract is `docs/contracts/admin.md`
(Users) in `itmo-widgets-backend`.

## List - `/admin/users`

`UsersPage` reads `GET /api/admin/users?query=&role=&restricted=&page=&size=20`: newest
registrations first, `query` matches an ISU prefix or a part of the name or of a group name, and the
filters combine with it (Backend's AND; `total` counts the filtered list).

- The search field waits 300 ms after the last key, then writes the trimmed text to the address and
  asks Backend; a new search starts from the first page. The text is cut at 100 characters, Backend's
  limit. When the address changes by itself (the navigation item, back) the field follows it.
- Two filters stand next to the search, each a closed trigger that reads as the whole clause once
  set (`Роль: Модераторы`, `Ограничения: Есть`) and has a clear button:
  - `Роль`: `Администраторы` (`role=ADMIN`) or `Модераторы` (`role=MODERATOR`);
  - `Ограничения`: `Есть` (`restricted=true`, a restriction in force now) or `Нет`
    (`restricted=false`).
    A change starts from the first page.
- The address keeps `q`, `role`, `restricted` and `page` (zero-based); all are dropped when empty. A
  `role` or `restricted` Backend does not take (it answers 400) is ignored, not sent.
- The total next to the field (`46 пользователей`) is the answer's `total`.
- From 641 px the list is a table: name with the avatar, ISU, the first group, roles and
  restrictions, registration date. The name is the row's link; a click anywhere else in the row
  opens the user too, unless it selects text. On a phone the same users are rows of a list: name,
  `ИСУ · group · date`, then the marks.
- The marks are the ones the card has next to its name: roles as tokens, `Администратор` before
  `Модератор`, and for a user a restriction limits now the count from `activeRestrictions`
  (`2 ограничения`, orange). A user with neither has `—` in the table and nothing on a phone.
- A user whose app has not uploaded a name yet is `Без имени`, in the list and as the title of the
  card; a sentence about them says `Пользователь с ИСУ <isu>`.

States: a spinner until the first answer, the last page under the soft overlay while the next one
loads, `Не удалось загрузить пользователей` with `Повторить`, `Никого не нашли` for a search without
matches, the same with `Под выбранные условия никто не подходит` and `Сбросить фильтры` when a
filter is set, and `Пользователей пока нет` for an empty list.

## Card - `/admin/users/:isu`

`UserPage` reads `GET /api/admin/users/{isu}` (`AdminUserDetail`). The title is the user's name
(`Пользователь` until it is known), with the ISU and the current group under it. Next to it
(`titleEnd` of `PageHeader`) stand the roles and, when something limits the user now, the count of
active restrictions (`2 ограничения`), counted from the restrictions of the card. `Пользователи`
above leads back to the list (its `back`); `В графе друзей` opens the friends graph with the user
picked (`/admin/graph?isu=<isu>`, [`graph.md`](graph.md)); `Записи в журнале` opens the audit log
narrowed to the user (`/admin/audit?target=user:<isu>`).

The panels follow the figures. `Ограничения` comes first when a restriction is active and last
when the user has only ended ones or none.

- **Figures**: last activity (relative, with the exact time under it; `—` when Backend has none),
  registration date, friends, links.
- **Доступ** (`AccessCard`):
  - `Модератор` asks for a confirmation, then grants or takes away the role:
    `PUT /api/admin/users/{isu}/roles/MODERATOR` or `DELETE` of the same path. The switch moves
    only after Backend's answer. For an administrator it is on and locked: they can do everything
    already. Afterwards `/api/admin/users` (the list shows roles) and `/api/admin/audit` are
    forgotten.
  - `Свои агенты` sends `PUT /api/admin/users/{isu}/agent-access {enabled}` at once: the beta of
    self-hosted agents, which keeps the agents already connected either way. Afterwards the user
    and `/api/admin/audit` are forgotten.
- **Группы**: every group Backend has stored.
- **Устройства** and **Клиенты** are two records Backend keeps apart, and the same phone is in
  both: as a device it signed in on, and as the app that talks to the server from it. Nothing in
  either joins them, so each panel says under its title what it lists.
- **Устройства**: phones the user signed in on. The count per platform (`Android 2 · iOS 1`) and, per device, its name, the
  platform, the build it last reported (`2.3.0-beta.5 (20295)`), the channel (GitHub, Google Play,
  App Store, TestFlight, installed by hand, debug build), when that report came and the last
  sign-in. A device that never reported a build (Android 2.2 and older, or a Backend before 1.8.0)
  shows `версия: нет данных` and the platform it registered with; a platform this web does not know
  is `Неизвестная платформа`, never Android.
- **Клиенты**: the programs that go to the server for the user: app installs (on the same phones),
  site sessions, agents and MCP servers from Backend client statistics,
  latest first: the name of a connection or the kind, the build, `своя сборка` for a custom build,
  the channel and source, the upstream version of a custom build, the OS or the browser, when it
  was last active and since when it is known. A kind this web does not know shows as sent. A
  Backend without client statistics sends none: `Нет данных о клиентах`.
- **Ограничения**: the last 50 restrictions of every state: what is taken away, `Действует`,
  `Истекло` or `Снято`, the reason and the period; a lifted one names who lifted it
  (`Кто снял: Анна Смирнова`, from `revokedByName`, `ИСУ <isu>` when Backend has no name), a link to
  their card. `Дело` opens the case
  (`/admin/moderation?case=<id>`), `Все ограничения` the user's list in the moderation section
  (`/admin/restrictions?isu=<isu>&all=1`). `Снять` on an active one asks for a confirmation that
  names what the user may do again, sends `POST /api/admin/moderation/restrictions/{id}/revoke`
  and forgets `/api/admin/moderation` and the user. On a phone the actions stand under the text.

States: a spinner, `Не удалось загрузить пользователя` with `Повторить`, and for `404 not_found`
`Пользователь не найден` with a link to the list. A failed change is an error toast and leaves the
page as it was.

## Code

- `api.ts`: paths, the changing requests and the prefixes they forget; `types.ts`: wire shapes
  (`roles` narrowed to the roles the web knows, the `app*` fields of a device and `clients`
  optional for an older Backend); `labels.ts`: names (`nameOf`, `subjectOf`), roles, platforms,
  capabilities, restriction states.
- `UsersPage.tsx`, `UserPage.tsx`, `AccessCard.tsx`, `UserPanels.tsx` (groups, devices, clients,
  restrictions), `RoleTokens.tsx`, `UserMarks.tsx` (roles and the restriction count, in a row and
  next to the name), `users.css`.

## Tests

`UsersPage.test.tsx`: the table with groups and roles, the restriction mark, the delayed search and
its place in the address, the return to the first page on a new search, restoring `q` and `page`,
the field following the address, paging, the role and the restriction filters (the request, the
address, the return to the first page), filters combined with the search from the address, filter
values Backend does not take, a filtered empty list and clearing it, the empty and the failed list,
opening a user from the name and from anywhere in the row, a user without a name, the phone list
with its marks.

`UserPage.test.tsx`: figures, groups and restrictions, roles in the header, the mark of active
restrictions and where their panel stands, what the devices and the clients are, a user without a
name, the way back, devices
(without a reported build, with one, an unknown platform), clients (custom builds, an unknown
kind, none), every empty panel, granting and taking away the moderator role with the confirmation
and what it forgets, a cancelled and a refused change, the locked switch of an administrator, agent
access both ways, revoking a restriction on a wide screen and on a phone, who lifted a restriction
(by name, by ISU, right after a revoke), restriction states and links, the link to the user's
audit entries, an unknown user and a failed load with a retry.

Synthetic data and the Backend stand-in are in `src/app/test/admin.ts` (`adminUserOf`,
`adminUserDetailOf`, `userRestrictionOf`, `usersBackend`, `mockUsers`; the stand-in filters by
`role` and `restricted` like Backend, counts `activeRestrictions` from the cards and names the
revoker), the phone width is
`mockScreenWidth` (`src/app/test/screen.ts`). The demo answers are in `src/app/test/demo/admin.ts`:
the list holds the whole demo population (`demo/people.ts`) and filters it on the server side as the
contract says; `activeRestrictions` of a row and the card's restrictions both come from what the
moderation demo keeps for that person, so a revoke anywhere shows in the list too. The times of a demo card hold together: nothing on it is
earlier than the registration, and the last activity is later than every device, client,
restriction and log entry about the user.

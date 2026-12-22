# Services - `/admin/services`, administrator

The web services of the site and who may open them (`src/app/features/services/`). Backend keeps the
registry and one role per person and service; the reverse proxy asks it on every request
to a closed service, and only on the listed paths (`/<id>/api/*`) of an open one
(`docs/contracts/services.md` in `itmo-widgets-backend`, ITMO.Widgets ADR 0052). What a role allows
inside a service is that service's business: the cabinet only grants and takes it away.

## The list - `ServicesPage`

`GET /api/admin/services`: a row per service with its icon, address, the number of people with a role
and `Открытый` or `Закрытый`. A row opens the service. `Добавить сервис` opens the form; the secret of
the new service is shown once after it.

## A service - `/admin/services/:service`, `ServicePage`

The service comes from the same list; an unknown id is `Сервис не найден`.

- **Выдать доступ**: an ISU number (six digits, checked before the request) and one of the service's
  roles, `PUT .../access/{isu}`. It works at once. A role may be granted before the person has an
  account, and a new role replaces the one they hold.
- **У кого есть доступ**: `GET .../access`, by ISU number. A person with an account is a link to their
  card; anybody else is `ИСУ <isu>` with `ещё не заходил в ITMO.Widgets`. `Отозвать` asks first and says
  what ends: the service closes on the next request, and with a client app the person's connection goes
  too. The toast says when a connection was revoked.
- **Новый секрет**: `POST .../secret` after a question. The old secret stops working for the service's
  access list at once, so Caddy and the service need the new one.
- **Изменить**: the form.

## The form - `ServiceDialog`

| Field         | Rule                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------ |
| `Адрес`       | only for a new service: the id, and `/<id>` as its path, the way Caddy serves it; never changes  |
| `Название`    | up to 60 characters                                                                              |
| `Значок`      | an SVG, PNG or WebP file kept as a `data:` URI of at most 8192 characters (a file of about 6 KB) |
| `Кому открыт` | closed (the default) or public                                                                   |
| `Роли`        | names separated by commas, at most 10; a role somebody holds cannot be removed (409)             |
| `ID клиента`  | optional, closed services only: the connected client whose pairing the role decides              |

The rules are Backend's and are checked here first, so a refusal is about what only Backend knows: an
unknown client (400) and a removed role that people hold (409), each shown under its field. A taken
address is refused before the request, because saving it would change that service.

## The secret - `SecretDialog`

Backend stores a hash, so the secret exists only in this dialog. It has to be answered (a click beside
it does nothing) and is gone when it closes: it is never a cache key and never stored.

## Names of roles

`member` is `Участник` and `admin` is `Администратор` (`labels.ts`); any other name is shown as the
service wrote it. Журнал uses the same words.

## The site's cookie

The services learn who the visitor is from the `iw_sso` cookie. A new sign-in brings it. For a browser
connected earlier `SessionProvider` sends `POST /api/client/sso` once per tab (`sessionStorage`,
`iw-sso`) as soon as the user is known, and ignores the answer.

## Types

`types.ts` is still written by hand although the OpenAPI snapshot has these routes now: make the types
aliases of the schema.

## Tests

`ServicesPage.test.tsx` covers the list, the closed section for a moderator, adding with the secret,
the checks of the form, granting, revoking with a connection, both refusals of Backend, a new secret, an
unknown service and the cookie request. The stand-in is `servicesBackend` in `src/app/test/services.ts`.

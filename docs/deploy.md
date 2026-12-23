# Развертывание

Домены обслуживает общий Caddy (`stacks/edge/Caddyfile` в `srvscripts`):
`/api/*` уходит в бэкенд (`itmowidgets:8080` и `itmowidgets-dev:8080`), пути
веб-сервисов (на prod - `/map/*` и `/ideas/*`, на dev пока ни одного) - в их контейнеры, все
остальное - в контейнер сайта (`itmowidgets-web:80` и `itmowidgets-web-dev:80`)
в сети `web`. Сжатие ответов делает Caddy.

Оба контейнера запускают один и тот же образ
`ghcr.io/alllexey-dev/itmo-widgets-web:sha-<12 символов коммита>` из корневого
`Dockerfile`: nginx с `deploy/site.nginx.conf` и сборкой `web/`. Образ собирает CI,
на сервер его ставит `platform deploy` (`srvscripts`): скачивает образ, переключает
контейнер, ждет, пока адреса из `SMOKE_URLS` ответят 200, и при неудаче сам
возвращает прежний образ. Серверные `compose.yaml` и `deploy.conf` лежат в
`srvscripts/stacks/itmowidgets-web{,-dev}/`, образ стека записан в `.env`
(`WEB_IMAGE`) в `/mnt/raid/srv/web/itmowidgets-web{,-dev}/`.

## Dev - `dev.widgets.alllexey.dev`

Каждый push в `main` запускает `deliver.yml`:

1. `build`: `scripts/verify.sh full`, сборка образа и публикация в GHCR. Теги
   неизменяемы: повторный запуск берет уже опубликованный образ.
2. `deploy-dev`: `platform deploy itmowidgets-web-dev sha-<...>` по ключу, которому
   на сервере разрешена только эта команда, потом
   `scripts/check-site.sh https://dev.widgets.alllexey.dev`.

Смерженный PR оказывается на dev без ручных шагов. PR проверяет `ci.yml`.

## Prod - `widgets.alllexey.dev`

Prod получает ровно тот образ, который уже работает на dev:

```bash
gh workflow run production.yml --repo alllexey-dev/itmo-widgets-web --ref main
```

`production.yml` проверяет, что для этого коммита прошел `deploy-dev`, ждет
подтверждения владельца в окружении `production`, запускает
`platform deploy itmowidgets-web sha-<...>` и
`scripts/check-site.sh https://widgets.alllexey.dev`. Запуск берет вершину `main`
на момент запуска; повторный запуск того же прогона выкатывает тот же коммит.

Выкладка на prod делается только по просьбе владельца.

## Проверка после выкладки

`check-site.sh` в обоих workflow проверяет адреса, заголовки и правила страниц.
Руками остается: `/app/login` (QR создается), `/api/app/version-info`, в консоли
браузера нет ошибок CSP; `platform doctor` без изменений.

## История и откат

```bash
ssh alllexey.dev platform history itmowidgets-web       # что и когда выкатывалось
ssh alllexey.dev platform rollback itmowidgets-web      # вернуть предыдущий образ
```

Для dev то же с `itmowidgets-web-dev`. Откат меняет состояние сервера и делается
по просьбе владельца. Чтобы вернуть более старую сборку:
`platform deploy itmowidgets-web sha-<12 символов>` с тегом нужного коммита.

## Доступ CI

- Окружения GitHub `development` и `production` (у `production` обязательное
  подтверждение владельца, ветка `main`). В каждом секрет `DEPLOY_SSH_KEY`; общая
  переменная репозитория `DEPLOY_KNOWN_HOSTS`.
- На сервере ключи записаны в `authorized_keys` с
  `restrict,command="/usr/local/bin/platform ssh-gate <стек>"`: они могут только
  `deploy <стек> <тег>` и `status <стек>` своего стека.
- Пакет GHCR публичный: сервер скачивает образ без входа в реестр.

## Локальный образ

Для локального образа без API и серверной сети:

```bash
docker compose up --build
```

Лендинг доступен на `http://127.0.0.1:8080/`, веб-версия - на `/app/`.

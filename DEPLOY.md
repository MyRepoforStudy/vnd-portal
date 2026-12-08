# Развёртывание на сервере (Docker Compose)

Пошаговая инструкция: клонировать репозиторий и поднять vnd-portal на своём сервере.

## 1. Требования на сервере

- Docker Engine + плагин Docker Compose (`docker compose version` должен работать).
- Исходящий доступ в интернет во время сборки образа (`npm ci`, скачивание `node:20-alpine`). За корпоративным прокси сборка сама берёт `http_proxy`/`https_proxy`/`no_proxy` из окружения оболочки (или `HTTP_PROXY`/… из `.env`) — см. раздел 11, если образ `node:20-alpine` не скачивается.
- Сетевой доступ с сервера до LDAP/AD-контроллера банка (порт из `LDAP_URL`, обычно 389/636).
- Открытый порт 3000 наружу (либо порт вашего reverse-proxy, если он терминирует TLS перед приложением — см. раздел 7).

## 2. Клонирование

```bash
git clone https://github.com/MyRepoforStudy/vnd-portal.git
cd vnd-portal
```

## 3. Настройка `.env`

```bash
cp .env.example .env
```

Обязательно заполните/проверьте в `.env`:

| Переменная | Значение |
|---|---|
| `NEXTAUTH_URL` | Реальный публичный URL сайта, например `https://vnd.bank.local`. **Без этого куки сессии не будут работать за HTTPS** — см. комментарий в `.env.example`. |
| `NEXTAUTH_SECRET` | Случайная строка: `openssl rand -base64 32` |
| `AUTH_DEV_MODE` | `false` — на проде вход должен идти только через реальный LDAP |
| `LDAP_URL`, `LDAP_BIND_DN`, `LDAP_BIND_PASSWORD`, `LDAP_BASE_DN`, `LDAP_SEARCH_FILTER` | Параметры вашего LDAP/AD |
| `ADMIN_LDAP_UID` | LDAP-логин (`sAMAccountName`) человека, который должен стать первым Admin — см. раздел 5 |
| `SESSION_MAX_HOURS` | Сколько часов действует вход, считая от момента логина (по умолчанию 8). LDAP проверяется только при входе, поэтому это и срок, в течение которого заблокированный в AD сотрудник может пользоваться уже открытой сессией |

Если реальных LDAP-параметров пока нет — оставьте `AUTH_DEV_MODE=true`, задеплойте так, проверьте, что всё работает, и переключите на реальный LDAP отдельным шагом, когда параметры появятся (изменить `.env` и перезапустить `docker compose up -d` — код трогать не нужно, см. README).

## 4. Запуск

```bash
docker compose up -d --build
```

Это автоматически, по цепочке зависимостей:
1. поднимет Postgres и дождётся его готовности;
2. соберёт образ приложения;
3. применит миграции (`migrate`, сервис-однострел);
4. создаст первого Admin, если задан `ADMIN_LDAP_UID` (`bootstrap-admin`, сервис-однострел — см. раздел 5);
5. запустит сам сайт на порту 3000.

Прогресс можно посмотреть так:

```bash
docker compose logs -f migrate bootstrap-admin app
```

## 5. Первый администратор

Без этого шага некому будет выдавать роли остальным — каждый новый LDAP-пользователь по умолчанию получает роль `NONE` (нет доступа), а назначить роль может только `ADMIN`.

Проще всего — задать `ADMIN_LDAP_UID=<ваш_логин_в_LDAP>` в `.env` **до** первого `docker compose up`: сервис `bootstrap-admin` создаст для этого логина учётку с ролью ADMIN, а при первом реальном входе через LDAP её имя/почта/отдел подставятся автоматически.

Если `.env` без `ADMIN_LDAP_UID` уже был применён — просто добавьте переменную и перезапустите:

```bash
docker compose up -d bootstrap-admin
```

(шаг идемпотентен — если учётка уже существует, он ничего не меняет).

## 6. Проверка

```bash
curl -f http://localhost:3000/api/health
# {"status":"ok"}
```

Откройте сайт в браузере, войдите под логином из `ADMIN_LDAP_UID` — должна открыться главная страница с пунктом «Администрирование» в меню.

## 7. Reverse proxy и TLS

Приложение само не терминирует TLS — это должен делать proxy перед ним (nginx, Caddy, Traefik или то, что уже есть в инфраструктуре банка). Главное требование: `NEXTAUTH_URL` в `.env` должен совпадать с адресом, который видит браузер (`https://...`), иначе NextAuth выставит куки без флага `Secure` и вход будет молча ломаться за HTTPS.

Минимальный пример для nginx (на самом сервере, вне docker-compose):

```nginx
server {
    listen 443 ssl;
    server_name vnd.bank.local;

    ssl_certificate     /etc/ssl/certs/vnd.bank.local.crt;
    ssl_certificate_key /etc/ssl/private/vnd.bank.local.key;

    # Приложение принимает файлы до 25 МБ. У nginx по умолчанию лимит 1 МБ —
    # без этой строки загрузка документа больше 1 МБ упадёт с ошибкой 413.
    client_max_body_size 25m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Если reverse-proxy тоже запускается в Docker на этом же хосте, можно убрать публикацию порта `3000:3000` у сервиса `app` в `docker-compose.yml` и подключаться к нему по имени сервиса (`app:3000`) через общую docker-сеть.

## 8. Обновление на новую версию

```bash
git pull
docker compose up -d --build
```

`migrate` и `bootstrap-admin` — идемпотентны, безопасно перезапускаются при каждом деплое.

После обновления, в котором появилось ограничение срока сессии (`SESSION_MAX_HOURS`), всем пользователям один раз придётся войти заново — сессии, выданные до этого обновления, не содержат времени входа и считаются истёкшими.

## 9. Резервное копирование

Данные живут в двух именованных Docker-томах:

```bash
# Дамп базы
docker compose exec postgres pg_dump -U vnd vnd_portal > backup-$(date +%F).sql

# Загруженные файлы документов
docker run --rm -v vnd-portal_vnd_uploads:/data -v "$(pwd)":/backup alpine \
  tar czf /backup/uploads-$(date +%F).tar.gz -C /data .
```

(имя тома может отличаться — уточните через `docker volume ls`, обычно `<папка-проекта>_vnd_pgdata` / `<папка-проекта>_vnd_uploads`).

## 10. Безопасность — на что обратить внимание

- Порт Postgres по умолчанию **не публикуется наружу** (см. комментарий в `docker-compose.yml`) — так и должно оставаться на проде.
- `AUTH_DEV_MODE` обязательно `false` в бою — иначе вход принимает любой пароль.
- `.env` содержит секреты (`NEXTAUTH_SECRET`, пароль сервисного LDAP-аккаунта) — не коммитьте его (уже в `.gitignore`), ограничьте права на файл (`chmod 600 .env`).

## 11. Сборка за корпоративным прокси

Прокси нужен в двух разных местах:

1. **Внутри сборки** (`npm ci`, `apk add`) — передаётся аргументами сборки из `docker-compose.yml`. Берётся из `http_proxy`/`https_proxy`/`no_proxy` в окружении оболочки, где вы запускаете `docker compose`, либо из `HTTP_PROXY`/`HTTPS_PROXY`/`NO_PROXY` в `.env`. Ничего настраивать не нужно, если прокси уже экспортирован в оболочке (`env | grep -i proxy`).
2. **Самому демону Docker** — для скачивания базового образа `node:20-alpine` с Docker Hub. Демон **не видит** переменные вашей оболочки. Если сборка падает на `FROM node:20-alpine` с `failed to resolve source metadata ... context deadline exceeded`, задайте прокси демону:

   Подставьте значения из `env | grep -i proxy` на сервере:

   ```bash
   mkdir -p /etc/systemd/system/docker.service.d
   cat > /etc/systemd/system/docker.service.d/http-proxy.conf <<'EOF'
   [Service]
   Environment="HTTP_PROXY=http://<адрес-прокси>:<порт>"
   Environment="HTTPS_PROXY=http://<адрес-прокси>:<порт>"
   Environment="NO_PROXY=localhost,127.0.0.1,<внутренний-домен>,<внутренние-подсети>"
   EOF
   systemctl daemon-reload
   systemctl restart docker
   ```

   `systemctl restart docker` перезапускает **все** контейнеры на сервере — делайте это в окно обслуживания. Проверка: `docker info | grep -i proxy`.

   Альтернатива без перезапуска демона — один раз скачать образ на машине с доступом и перенести: `docker save node:20-alpine | gzip > node20.tar.gz`, на сервере `docker load < node20.tar.gz`.

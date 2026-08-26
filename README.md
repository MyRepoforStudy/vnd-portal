# vnd-portal — База ВНД

Внутренний портал банка для Базы ВНД (внутренних нормативных документов): положений, регламентов, инструкций и порядков. Отдельный, изолированный сервис — не связан по коду или деплою с общим корпоративным порталом, хотя переиспользует его дизайн-систему и подход к LDAP-авторизации.

## Роли и доступ

- **NONE** — роль по умолчанию для каждой новой LDAP-учётки. Видит только страницу `/access-pending` (без каких-либо данных о документах) и может отправить заявку на базовый доступ.
- **VIEWER** — просмотр и скачивание опубликованных документов, поиск, избранное.
- **HR** — всё, что у VIEWER, плюс создание/редактирование документов, загрузка новых редакций, публикация (самопубликация разрешена), управление категориями.
- **ADMIN** — всё, что у HR, плюс управление ролями пользователей, очередь заявок на доступ, журнал аудита.

Роль назначается администратором вручную через `/admin/users` — LDAP подтверждает только личность пользователя, не права.

## Локальный запуск (без Docker)

```bash
npm install
npx prisma dev          # поднимает локальный Postgres, выводит DATABASE_URL — вставьте его в .env
npx prisma migrate dev
npm run prisma:seed
npm run dev
```

Скопируйте `.env.example` в `.env` и заполните `DATABASE_URL`/`NEXTAUTH_SECRET` перед первым запуском. `AUTH_DEV_MODE=true` (по умолчанию в `.env.example`) позволяет войти под любым логином/паролем — используйте тестовые учётки из seed-скрипта:

| Логин | Роль | Пароль |
|---|---|---|
| `admin.user` | ADMIN | любой |
| `hr.user` | HR | любой |
| `viewer.user` | VIEWER | любой |
| `none.user` | NONE (без доступа) | любой |

## Развёртывание на сервере (Docker)

```bash
git clone https://github.com/MyRepoforStudy/vnd-portal.git
cd vnd-portal
cp .env.example .env   # заполнить NEXTAUTH_URL/NEXTAUTH_SECRET/LDAP_*/ADMIN_LDAP_UID
docker compose up -d --build
```

Миграции и создание первого Admin-аккаунта (по `ADMIN_LDAP_UID`) применяются автоматически при каждом `docker compose up`, без ручных шагов — подробности, reverse proxy/TLS и резервное копирование см. в **[DEPLOY.md](DEPLOY.md)**.

## Подключение к реальному LDAP/AD

Когда параметры боевого LDAP-сервера банка будут известны:

1. Установите `AUTH_DEV_MODE=false`.
2. Заполните `LDAP_URL`, `LDAP_BIND_DN`, `LDAP_BIND_PASSWORD`, `LDAP_BASE_DN`, `LDAP_SEARCH_FILTER` в `.env`.

Больше никаких изменений в коде не требуется — `lib/auth.ts` уже переключается между `authenticateWithDevMock` и `authenticateWithLdap` (`lib/ldap.ts`) по этому флагу.

## Архитектура

- **Next.js 14 (App Router) + TypeScript + Prisma + PostgreSQL + Tailwind** — тот же стек, что у сестринских проектов (TaskManager, corporate-portal) в этой организации.
- **Auth**: NextAuth (JWT-сессии) + `ldapts`, переиспользовано из `corporate-portal` — рабочая, проверенная реализация, а не самописная заглушка.
- **RBAC**: `lib/rbac.ts` (`requireRole`/`requireAdmin`/`requireHrOrAdmin`/`requireViewerOrAbove`) — каждый API-роут и HR/ADMIN-страница перепроверяет роль на сервере independent от `middleware.ts` (тот — только UX-гейт, не источник истины: Prisma не может работать в Edge-рантайме, поэтому `middleware.ts` читает роль из JWT на момент входа, а `lib/auth.ts`'s `session` callback перечитывает роль из БД при каждом обращении к `getServerSession`/`useSession`).
- **Документы**: `Document` (стабильная сущность) + `DocumentVersion` (история редакций, статусы `DRAFT → ON_REVIEW → PUBLISHED → ARCHIVED` — см. `lib/document-state-machine.ts`). Не более одной опубликованной версии на документ гарантируется транзакцией публикации.
- **Доступ к ограниченным документам**: плоский allow-list `DocumentAccess` (по пользователю или LDAP-департаменту) — не общий permissions engine, см. `lib/access-control.ts`.
- **Файлы**: хранятся на диске вне `public/` (`uploads/documents/`), отдаются только через `/api/documents/[id]/download` с проверкой ACL и записью в аудит-лог — в отличие от `public/`, к которому Next даёт доступ без авторизации.
- **Поиск**: нативный Postgres full-text (`tsvector`/GIN, см. миграцию `*_search_index`) — без Elasticsearch.
- **Аудит**: одна таблица `AuditLog` для входов, просмотров, скачиваний, публикаций, смены ролей и решений по заявкам.

## Известные упрощения v1

- Запрос доступа к конкретному ограниченному документу (`AccessRequest.type = DOCUMENT_ACCESS`) есть в схеме и API, но нет полноценного UI-флоу — ограниченные документы, к которым нет доступа, просто не видны в списках (это осознанное решение: allow-list, не каталог "видно, но нельзя скачать").
- Переключатель языка (KZ/RU/KO) и уведомления, присутствующие в дизайне corporate-portal, не перенесены — контент только на русском, без бэкенда уведомлений.
- Нет принципа "четырёх глаз" при публикации: HR может опубликовать свой же документ.

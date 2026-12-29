# Frontend Foundation & API Integration — 9 December 2026

The frontend now reads Spring Boot data. Start the backend before using the UI;
API failures show retry states. With OIDC configured, customers can reserve and pick up offers, partners can operate their venue, and admins can approve applications. Development seed venues and stock are unverified examples.

Start Docker, copy `.env.example` to `.env`, and set a local database user and
unique password. Then run from the repository root:

```sh
npm ci
make dev
# Optional, in a second terminal after startup:
make dev-seed
```

The launcher selects Java 17 automatically on macOS and searches up to 100 ports
per service, starting at 8080 for Spring Boot and 3000 for Next.js. It prints both
URLs after startup. Ctrl+C stops both process trees. On other systems, select
Java 17 with JAVA_HOME.
Set `BACKEND_PORT` and `FRONTEND_PORT` to require specific ports, for example
`BACKEND_PORT=8081 FRONTEND_PORT=3001 make dev`. The launcher also accepts
`SERVER_PORT`, the port in a local HTTP `BACKEND_URL`, and `PORT` as backend
overrides in that order after `BACKEND_PORT`.
For local OIDC, open the printed frontend URL and register that exact origin
with `/api/auth/callback` at the provider. Fixed ports keep the callback URI stable.
`make dev` (`npm run dev:all`) starts PostgreSQL 17, waits for database health,
and runs Spring with Flyway before starting Next.js. Ctrl+C stops the apps.
Use `docker compose stop db` to stop the database and retain its data. Explicit
`SPRING_PROFILES_ACTIVE` or `DB_URL` settings select manual backend configuration.
See [local database operations](docs/backend/DATABASE.md#local-postgresql) for
credentials, seed details, backup, and restore.

`npm run dev` still starts only Next.js. For separate terminals or an external
backend, use the manual commands below. Both services must be available; after
starting Spring, use “Повторить загрузку” or reload the page.

```sh
npm ci
# Terminal 1, Java 17; creates a fresh in-memory development dataset explicitly:
cd backend
SEED_DEMO=true DB_URL='jdbc:h2:mem:damtap-dev;DB_CLOSE_DELAY=-1' ./mvnw spring-boot:run
# Terminal 2, repository root:
BACKEND_URL=http://127.0.0.1:8080 npm run dev
# Production build/start also require BACKEND_URL (trusted service origin).
```

On macOS select Java 17 with `export JAVA_HOME=$(/usr/libexec/java_home -v 17)`.
PostgreSQL/prod configuration and OIDC requirements remain in [backend development](docs/backend/DEVELOPMENT.md).
Use a disposable database for tests. PostgreSQL fixtures load on demand and
restarts retain stock and deadlines.

```sh
BACKEND_URL=http://127.0.0.1:18080 make check
# Above creates production frontend/backend builds for this isolated browser harness:
npm run test:integration
make integration # real disposable PostgreSQL, see backend testing documentation
```

Run the three-role browser scenario on a fresh PostgreSQL 17 cluster with
`npm run test:marketplace`. See the [environment and prerequisites](docs/frontend/TESTING.md#marketplace-on-postgresql).

[Engineering report](docs/frontend/REPORT.md) · [Architecture](docs/frontend/ARCHITECTURE.md) ·
[API and freshness](docs/frontend/API_INTEGRATION.md) · [Testing](docs/frontend/TESTING.md).
The earlier implementation notes below describe the pre-integration prototype.

# DamTap

DamTap — маркетплейс еды по выгодным ценам в Астане. Находите блюда по вкусу,
сохраняйте любимое и помогайте сокращать пищевые отходы.

Интерфейс на русском языке: поиск по блюдам, заведениям, районам и адресам,
категории, сортировка предложений, карточки с деталями самовывоза и избранное. Фирменный знак Fork in D — тёмно-бирюзовая D с белой трёхзубой вилкой и зелёным листом; используется точный предоставленный логотип с надписью DamTap.

Поиск на Fuse.js допускает опечатки, лишние пробелы, другой порядок слов,
транслитерацию и неверную русскую/английскую раскладку. Английские названия
демо-блюд добавлены в `data/search-aliases.ts`: например, `croissant`,
`chicken bowl` и `seafood soup`. Это словарь текущего каталога, а не переводчик
произвольных запросов. Один поиск используется для подсказок и результатов;
категория, бюджет, район и избранное продолжают ограничивать выдачу.
Числа в категориях учитывают все остальные условия поиска, исключая выбранную
категорию. При возврате из блюда восстанавливаются позиция и фокус карточки;
условия каталога остаются в URL. Позиции хранятся в рамках вкладки не более часа.
Фотографии используют небольшие размытые превью, которые Next.js создаёт при
сборке. Уведомления об избранном называют блюдо, чтобы было понятно, что отменяется.

В подсказках пустого поиска доступны шесть последних выполненных запросов.
История хранится в этом браузере, включает поиск с главной и очищается кнопкой
«Очистить историю». Завершённые, распроданные и удалённые предложения доступны
в раскрываемом архиве избранного; удаление поддерживает отмену в уведомлении.
Статус самовывоза показывает ожидание в минутах, начало и окончание выдачи.
Обновления планируются по временным границам, без секундного пересчёта каталога.
В Spring сроки демонабора сохраняются при переходах и перезагрузке. Сроки в уже заполненной базе не продлеваются. Для нового сеанса с пустой базой в памяти используйте `npm run demo`.

В демо-каталоге 20 предложений, каждое со своей сгенерированной фотографией.
Файлы WebP 1536×1024 находятся в `public/images/food/`; промпты и происхождение —
в `generation.json` в той же папке. Происхождение изображений указано в деталях
блюда. Это примеры подачи для демо, не фотографии заведений.
На главной первыми показаны последние добавленные предложения; сортировки
по цене, скидке и сроку продолжают работать по соответствующим значениям.

## Разработка

Next.js App Router, React, TypeScript, Tailwind CSS v4. Основной шрифт — Manrope.

```bash
npm install
npm run dev
npm run lint
npm test
npm run build
npm start
```

Для сборки используется Webpack. Manrope включён в репозиторий в `public/fonts`; сборка не скачивает шрифты и не требует Google Fonts. Просмотр на карте пока недоступен.

Правила оформления и использования логотипа — в [DESIGN.md](DESIGN.md).
Границы текущей реализации — в [PRODUCT.md](PRODUCT.md).

## Бэкенд

Spring Boot API находится в `backend/`. Требуется Java 17 или новее.

Бэкенд разделён на модули каталога, бронирования, партнёрских заявок и ценообразования
со статической и динамической стратегиями. Для PostgreSQL предусмотрены Flyway и отдельные профили
`postgres` / `prod`; локальная H2 сохранена для совместимости. Проверка сборки,
форматирования и обычных тестов: `cd backend && ./mvnw verify`. Интеграционные
PostgreSQL-тесты: `./mvnw -Ppostgres-it verify` (Docker или отдельная тестовая БД).

Инструкции запуска, миграции и ограничения безопасности — в
[документации бэкенда](backend/README.md). Результаты рефакторинга — в
[инженерном отчёте](docs/backend/REPORT.md).

```bash
cd backend
./mvnw test
./mvnw spring-boot:run
```

По умолчанию API слушает `127.0.0.1:8080`, данные сохраняются в H2
(`backend/data/` при запуске из `backend/`). Настройки: `DB_URL`, `DB_USER`,
`DB_PASSWORD`, `PORT`, `SERVER_ADDRESS`, `SEED_DEMO`, `ADMIN_API_KEY`.

Главная, каталог и страницы предложений используют Spring API. Условия подключения аккаунтов описаны в [AUTH.md](docs/frontend/AUTH.md).
Авторизация, покупка, бронирование и отправка партнёрских заявок через интерфейс
недоступны.

### Защита API

Бронирование, чтение брони и отправка партнёрской заявки требуют `Authorization: Bearer <JWT>`. Укажите
`CUSTOMER_JWT_ISSUER` (HTTPS URL доверенного OIDC-провайдера) и
`CUSTOMER_JWT_AUDIENCE` (audience DamTap). Проверяются подпись, issuer, audience,
срок действия и subject. Без настройки эти операции возвращают 503;
неподтверждённый клиент не может списывать остатки. Провайдер должен выдавать
идентичность после реальной проверки пользователя. Регистрация и выдача токенов
не реализуются этим API. HTTPS должен завершаться на доверенном ingress.

Один покупатель может забронировать суммарно не более трёх порций одного
предложения. Проверка квоты и списание остатков выполняются под одной блокировкой
строки БД. Бронь читается только владельцем; прежние анонимные записи без владельца
через публичное API больше не выдаются. Цены по-прежнему рассчитывает сервер.

Партнёрская заявка требует JWT с `email_verified=true` и совпадением `email`
токена с адресом заявки. Один подтверждённый аккаунт может создать одну заявку;
повторная отправка возвращает исходный receipt. Уникальный `email_key` защищает новые записи от конкурентного дублирования;
при конфликте возвращается 409 с возможностью повторить запрос. Добавленные колонки
nullable для совместимости с прежней БД (включая уникальный applicant_id): существующие записи не удаляются и не
переписываются. Старые заявки остаются у администратора; новый запрос на занятый email получает 409.
Email подтверждается провайдером; право представлять заведение нужно отдельно
проверить до одобрения заявки.

По умолчанию JSON ограничен 16 КиБ до десериализации, включая chunked-тела; превышение даёт 413. Admin-ключ проверяется до чтения тела. По умолчанию публичные записи ограничены
30 запросами в минуту на сетевого peer и 300 суммарно на процесс; превышение даёт
429 и Retry-After. Для административного API — 120 попыток в минуту на peer.
Параметры: `app.public-write-limit-per-minute`,
`app.global-write-limit-per-minute` (положительные целые).

Limiter локален одному экземпляру приложения. При нескольких экземплярах нужен
общий limiter на ingress/в общем хранилище. X-Forwarded-For и Forwarded не доверяются:
за Next.js peer будет адресом proxy, и лимит разделят его клиенты. Для публичного
развёртывания настройте клиентские квоты на доверенном ingress, сохранив серверные
пределы; не включайте доверие к произвольным заголовкам клиента. Ограничения частоты
не заменяют проверку покупателя и защиту OIDC-провайдера от массового создания аккаунтов.

## Проверки качества

Проверенные версии: Java 17, Maven Wrapper 3.9.9, Node.js 24. `make check` запускает
repository checks, backend verify и frontend lint/typecheck/tests/build. Форматирование
локально: `make format`; PostgreSQL-тесты: `make integration`; security scans: `make security`.
CI не меняет исходники; lint warnings, статические нарушения, ошибки типов/тестов и
согласованные coverage-пороги блокируют проверки.

[Команды и покрытие](docs/engineering/CODE_QUALITY.md) ·
[Политика CI и main Ruleset](docs/engineering/QUALITY_GATES.md) ·
[Статический анализ и точные исключения](docs/engineering/STATIC_ANALYSIS.md) ·
[Security scanning](docs/engineering/SECURITY_SCANNING.md) ·
[Результаты внедрения](docs/engineering/REPORT.md).

## Демо для показа

`npm run demo` запускает отдельный каталог на http://localhost:3001/offers и backend
на 127.0.0.1:8081. В нём 20 предложений, доступных для самовывоза сразу и действующих
от 1 часа до 5 часов 42 минут по данным demo-offers.json. Используется отдельная H2 в памяти: существующие данные, заказы и
ключи не нужны. Новый запуск создаёт свежий демонабор. Остановка — Ctrl+C.
Если порты заняты: `DEMO_FRONTEND_PORT=3002 DEMO_BACKEND_PORT=8082 npm run demo`.
`make dev-seed` добавляет примеры в локальную PostgreSQL. Перезапуск сохраняет
сроки и остатки.

# Database

Production target: PostgreSQL 17, JDBC/HikariCP, Flyway; Hibernate `validate`. `postgres` profile enables these independently of `prod`. Default `dev` retains file H2 and `ddl-auto=update` solely for compatibility. Do not use dev for deployment. `test` uses disposable H2. PostgreSQL integration tests use actual PostgreSQL and validate the Flyway schema.

V1 creates offers, ordered allergens, reservations and partner applications. Checks protect quantities, whole-KZT prices, discount consistency and pickup windows. Foreign keys retain referenced offers; there is no cascade deleting orders. UUID reservation/application identifiers and string offer IDs preserve API contracts. Nullable customer/applicant/email keys permit explicit legacy imports; anonymous reservations remain unreadable through ownership queries.

Indexes cover available expiry/category/price, reservation customer quota aggregates, application chronology and normalized email lookup. SQL substring search remains a scan; no unmeasured throughput or latency gain is claimed. Hikari has 10 connections by default, 5s acquisition timeout; PostgreSQL sessions limit lock wait to 5s and statements to 15s. Read committed plus a pessimistic write lock on the offer serializes stock and per-customer quota. No competing optimistic version strategy is used.

V6 adds an index for owner-scoped, newest-first reservation history and a unique constraint on customer and idempotency key. Legacy rows keep null keys and expected prices. A confirmed price, when provided, must match the server's price snapshot. A losing concurrent insert rolls back stock changes before the application reads the winning reservation in a new transaction.

## Local PostgreSQL

Start Docker with Compose v2. From the repository root, copy `.env.example` to
the ignored `.env` and set `DB_USER` and a unique `DB_PASSWORD`. Keep the same
credentials for an existing volume. PostgreSQL uses these variables when it
initializes the volume. Set `DB_PORT` in `.env` if loopback port `55432` is busy.

```sh
npm ci
make dev
# Optional, once the launcher prints both URLs
make dev-seed
```

The launcher starts only the Compose `db` service and waits for an authenticated
SQL health check. Spring applies the existing Flyway migrations, then Next.js
starts once the API is ready. `make dev-seed` uses the local container's Unix
socket. It adds two restaurants, offers and sample reservations that feed the
partner analytics queries. Re-running it preserves fixture stock and dates. To
view the partner dashboard with local OIDC, set `DAMTAP_DEMO_OWNER_SUBJECT` to
the test owner's OIDC `sub` before the first seed. Without it the owner is
`damtap-local-owner`. Configure OIDC as usual to sign in.

Ctrl+C stops Spring and Next.js. The database keeps running until stopped.

```sh
docker compose stop db                # Stop the database, keep the container and data
docker compose down                   # Remove local containers, keep the named volume
docker compose up --wait db           # Start or recreate the database container
```

Keep `postgres-data` to retain the data. `make integration` uses its own
Testcontainers database or an explicitly supplied disposable
`damtap_refactor_test` database. Keep the local `.env` and its database for `make dev`.

### Backup and restore

With the database running, save a custom-format dump. Keep the dump private.

```sh
mkdir -p .cache/local-postgres
(umask 077; docker compose exec -T db sh -ec \
  'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  > .cache/local-postgres/damtap.dump)
```

Restore into a fresh database in the same local container. Choose an unused name
if `damtap_restored` already exists. The dump includes Flyway history.

```sh
docker compose exec -T db sh -ec \
  'createdb -U "$POSTGRES_USER" damtap_restored'
docker compose exec -T db sh -ec \
  'pg_restore --exit-on-error --single-transaction --no-owner \
    -U "$POSTGRES_USER" -d damtap_restored' < .cache/local-postgres/damtap.dump
```

To use the restored database, stop the apps and run `DB_NAME=damtap_restored make dev`.
To return to the original database, stop the apps and run `make dev` with the
original `.env`.

## Fresh database

Provide DB_URL (`jdbc:postgresql://host:5432/database`), DB_USER and DB_PASSWORD, then run with `--spring.profiles.active=postgres`. Use `prod` for deployment (includes postgres and requires trusted OIDC configuration). Flyway creates a fresh schema, then Hibernate validates it. Production does not seed demo data. Do not combine postgres with dev/test. Keep credentials out of committed files, commands shared with others, logs and tickets.

Use a Unicode-aware locale for Cyrillic case-insensitive search. PostgreSQL 17 can initialize a new cluster with the built-in `C.UTF-8` locale. [PostgreSQL locale support](https://www.postgresql.org/docs/17/locale.html).

## Existing data and rollback

No existing database was migrated. The checkout contained no backend/data directory; external installations are unknown. H2 stays functional. Never point Flyway at a populated unversioned schema and enable baseline-on-migrate: automatic baselining and Flyway clean are disabled.

For a real migration: stop writers, take a consistent backup, verify restore, export H2 with exact timestamps/UUIDs, inventory/price snapshots and ownership IDs, validate all new constraints and duplicates, import into a separate PostgreSQL database after applying migrations, then reconcile table counts, allergen order, totals, foreign keys and owner access. Preserve null legacy owners and do not fabricate identity or email verification. Rehearse this procedure and a restore before switching traffic. Retain the source until reconciliation and acceptance. No automated import has been implemented or tested against user data.

Migrations are forward-only. Never edit an applied migration or use repair to hide drift. Add a corrective version; destructive rollback requires a tested backup restore and reconciliation of writes since backup. Testcontainers creates disposable databases; the external integration-test path only accepts a database named `damtap_refactor_test`, which tests clear. Never use it with valuable data.

## ER diagram

```mermaid
erDiagram
  PARTNER_APPLICATIONS ||--o| RESTAURANTS : approves
  RESTAURANTS ||--o{ RESTAURANT_MEMBERS : grants
  RESTAURANTS ||--o{ RESTAURANT_LOCATIONS : has
  RESTAURANT_LOCATIONS ||--o{ LOCATION_HOURS : defines
  RESTAURANT_LOCATIONS |o--o{ OFFERS : hosts
  OFFERS ||--o{ OFFER_ALLERGENS : contains
  OFFERS ||--o{ RESERVATIONS : reserves
  OFFERS {
    varchar id PK
  }
  OFFER_ALLERGENS {
    varchar offer_id FK
    int allergen_order PK
  }
  RESERVATIONS {
    uuid id PK
    varchar offer_id FK
    varchar customer_id
    int unit_price
  }
  PARTNER_APPLICATIONS {
    uuid id PK
    varchar applicant_id UK
    varchar email_key UK
  }
```

Identity is external. Approved applications grant the applicant ownership of a restaurant. Managed offers reference the restaurant and pickup location. Legacy offers retain their display-only venue.

V2 adds nullable initial marketplace price, minimum price and initial inventory. New offers record initial values. Managed offers can set a validated floor through the partner pricing workflow. Existing rows are not backfilled with invented history. For legacy rows, pricing uses the current price as a conservative floor and leaves initial price/inventory unknown. Price snapshots on reservations never change. A later pricing update must hold the same offer row lock and update current price/floor consistently with DB constraints.

### Restaurant rollout

V7 adds restaurants, memberships and locations, and links managed offers to a tenant and pickup location. Existing offers have null tenant and publication state and stay on their existing lifecycle. Approval uses the recorded applicant subject; legacy applications without one require a fresh verified application or a separately reviewed recovery process. V8 adds code digests and explicit no-show timestamps. Existing reservation status values remain valid under both migrations.

Apply V7 and V8 additively before enabling partner writes. Finish rolling out readers and customer clients before allowing managed offers or new reservation states. A prior binary knows only the original statuses and cannot safely operate on managed bookings. Before rollback, stop partner writes and verify the previous binary's data compatibility. After managed writes begin, prefer roll-forward; restore only with a rehearsed reconciliation plan. [Flyway versioned migrations](https://documentation.red-gate.com/flyway/flyway-concepts/migrations/versioned-migrations)

V9 indexes pickup digest cleanup. V10 and V11 add food-safety deadlines and
pricing priority. V12 adds [administration and audit storage](ADMINISTRATION.md)
and registers subjects from historical application, reservation and membership data.

V13 tracks offer-photo ownership and cleanup references. The image objects live
in storage configured separately from PostgreSQL. V14 adds nullable recorded
payments and an append-only revision history. V15 adds publication snapshots,
stock movements, physical reconciliation revisions and restaurant-day events.
Existing records retain unknown publication snapshots and payment amounts.
Back up the photo storage alongside the database before pilot rollout.

## Данные покупателя и уведомления

V16 добавляет предпочтения и избранное с привязкой к `platform_accounts`.
Запись об исключении предложения остаётся в базе, чтобы отложенный импорт
больше его не добавил. Сохраняется идентификатор даже после скрытия предложения.

V17 добавляет подписки на заведения, очередь событий и входящие уведомления.
V18 планирует напоминания и истечение для броней с открытым или предстоящим
окном выдачи на момент обновления. История оплат, броней и цен не переписывается.
Dev-профиль H2 выполняет совместимые определения из V16 и V17 при запуске.

Обработчик выбирает ограниченную порцию событий через `FOR UPDATE SKIP LOCKED`.
Задание с истёкшей арендой снова доступно. После пяти попыток оно остаётся
в `customer_outbox` со статусом `FAILED` для диагностики. Запись уведомления
и продвижение задания фиксируются вместе. При сбое следует проверить состояние
события, статус цели и журнал обработчика перед повторной постановкой задания.

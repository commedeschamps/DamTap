# Staging and recovery

## Staging

Use [compose.staging.yaml](../../compose.staging.yaml) as a standalone manifest with
the tested image repository in `DAMTAP_BACKEND_IMAGE_REPOSITORY` and its 64-character digest in `DAMTAP_BACKEND_IMAGE_SHA256`. It binds the backend to loopback for the
existing TLS reverse proxy or Next.js instance. It expects external PostgreSQL 17,
runs a read-only backend container, drops capabilities and allows graceful shutdown.
It exposes the existing detail-free health endpoints over HTTP. Metrics are available
through local JVM JMX in staging. Keep remote JMX and public Actuator metrics closed.

Set `DB_URL` to a JDBC URL with `sslmode=verify-full` and
`sslrootcert=/run/secrets/db-ca.pem`. The database hostname must match its certificate.
Provide the CA, runtime password and Flyway password files through the manifest's
`DAMTAP_DB_CA_FILE`, `DAMTAP_DB_PASSWORD_FILE` and `DAMTAP_FLYWAY_PASSWORD_FILE`
settings. On a Linux host, make password files readable by container UID 10001
only (0400) and verify access after any user namespace remapping. Compose file-backed
secrets inherit the source file's ownership and mode. Use distinct PostgreSQL roles. The Flyway role owns the application schema
and performs DDL. Grant the runtime role schema usage and DML on application tables;
reserve schema history writes and DDL for Flyway. Set default privileges for future
tables. Before opening ingress on a new database, run
`REVOKE ALL ON TABLE public.flyway_schema_history FROM damtap_runtime` using the
schema owner and verify the runtime grants. [pgJDBC TLS](https://jdbc.postgresql.org/documentation/ssl/)

Use the staging HTTPS OIDC issuer and the staging API audience. Optionally pin the
provider's trusted HTTPS public key set with `CUSTOMER_JWT_JWKS_URI` to remove metadata
discovery from token verification. Issuer, audience, expiry and subject still validate.
Pick a distinct staging audience, allowlist stage administrator subjects and configure
the existing Next.js client and exact callback URI separately. The direct JWKS setting
is Spring-only. Browser login still relies on provider metadata. [Spring Security JWT](https://docs.spring.io/spring-security/reference/6.5/servlet/oauth2/resource-server/jwt.html)

Runtime connection acquisition is 5 seconds. pgJDBC has a 3-second connect timeout and
20-second socket read timeout. PostgreSQL keeps the existing 5-second lock and
15-second statement timeouts for runtime connections. Flyway uses its own connections
and can use separate credentials. Size `DB_POOL_MAX` against the database's usable
connection budget across **all** replicas, reserving slots for Flyway and operators.
Keep the defaults until pool and database wait measurements justify changes.

## Lifecycle and recovery

Offer availability and reservation expiry keep using the injected clock. An expired
reservation still displays `EXPIRED` and an authorized partner still records `NO_SHOW`.
The pickup digest cleanup reads the same window endpoint. Each scheduled tick clears
up to 100 expired managed pickup digests in one SQL statement. PostgreSQL skips locked
reservations, and a rerun only sees remaining digests. The job changes no business
status, stock, price or idempotency data. It retries on the next tick after a database
failure. Staging enables it by default. Use `PICKUP_CODE_CLEANUP_ENABLED` to opt in or
out and `PICKUP_CODE_CLEANUP_DELAY` to set the ISO-8601 delay (default `PT30S`).

V9 adds a partial index concurrently. Existing migrations and application rows are
preserved. If an interrupted V9 leaves an invalid index or a failed Flyway record,
check `pg_index.indisvalid` and Flyway history before retrying. Remove an invalid
index in a controlled maintenance session and reconcile Flyway history with the
recorded failure. Verify V9 and the restore on a disposable clone first.
[Concurrent index builds](https://www.postgresql.org/docs/17/sql-createindex.html) ·
[Flyway locks](https://documentation.red-gate.com/flyway/reference/configuration/flyway-namespace/flyway-postgresql-namespace/flyway-postgresql-transactional-lock-setting)

Watch `http.server.requests`, `hikaricp.connections.pending`,
`hikaricp.connections.timeout`, `damtap.dependency.unavailable` (OIDC or PostgreSQL),
`damtap.reservation.transactions`, `damtap.reservation.operation.committed` and
`damtap.pickup.cleanup.*`. Aggregate with low-cardinality labels. Correlate user-facing
errors through the response `X-Request-ID` and the structured log request ID. During a
PostgreSQL outage check readiness DOWN, liveness UP, and bounded 503 responses. After
recovery repeat uncertain booking requests with their original body and idempotency
key. Verify OIDC discovery, JWKS rotation, temporary JWKS failure and recovery using
staging credentials and the current issuer policy.

## Reproducible workload

1. Start the backend against an empty, migrated PostgreSQL database named
   `damtap_load_test` on an isolated host or via a loopback tunnel. Use a disposable
   JWT with enough lifetime for the run. For the synthetic burst, give the isolated
   app `PUBLIC_WRITE_LIMIT=180` and `GLOBAL_WRITE_LIMIT=300`. Production limits
   remain independent of this workload.
2. Run `psql -d damtap_load_test -f scripts/load/seed.sql` with your disposable
   database connection settings. It inserts 20,000 sample offers, 2,000 live and
   1,000 eligible for markdown. Booking targets have fixed 800 KZT prices.
3. Set `LOAD_ORIGIN` to the loopback origin and supply `LOAD_BEARER` via the shell
   environment. Run `node scripts/load/marketplace.mjs` on Node 24. The script drives
   10 catalogue requests and 2 booking attempts per second for 600 seconds by default.
   `LOAD_SECONDS` accepts 1–600. Catalogue traffic is split evenly across price order,
   category and pagination, the home response and discount with a price cap. The
   runner reports p95, p99, outcome counts and errors. Use an independent clean fixture
   for static and dynamic modes.
4. Verify booking rows equal stock decrements and no offer went below zero. On a clean
   successful run the first two values below equal twice the run duration.

   ```sql
   SELECT (SELECT count(*) FROM reservations) AS reservations,
          sum(10 - quantity_left) AS decrements, min(quantity_left) AS minimum_stock
   FROM offers;
   ```

Record application revision, PostgreSQL version, pool settings, machine, dataset and
pricing strategy. Sample pool wait metrics and PostgreSQL `pg_stat_activity`
`wait_event_type` while the test runs. Keep business conflicts separate from transport
errors and 5xx. Treat the 300 ms catalogue p95, 500 ms booking p95 and under 0.5% 5xx
in the engineering proposal as provisional targets. A short local run is a comparison
and smoke test. Before rollout, run the full-duration workload, recovery rehearsal and
alerts in staging, then record staging RPO/RTO and capacity.

## Release rehearsal

Rehearse restoration in a separate database and record observed RPO and RTO. Check identity provider cold starts and key rotation, database disconnects, replay of a booking after an uncertain response, and alert delivery. Verify the previous app version works against the migrated schema before rolling back an image. Use the [database guide](../backend/DATABASE.md#backup-and-restore) for backup and restoration.

## Фотографии предложений

Локально Spring сохраняет нормализованные JPEG в `./data/offer-photos`
(`OFFER_PHOTOS_DIRECTORY` меняет путь). Для нескольких экземпляров API
используйте общий приватный объектный бакет. Драйвер `supabase` использует
Storage HTTP API через HTTPS. Передайте Spring `OFFER_PHOTOS_STORAGE=supabase`,
`OFFER_PHOTOS_OBJECT_ORIGIN` (origin проекта), `OFFER_PHOTOS_OBJECT_BUCKET` и
`OFFER_PHOTOS_OBJECT_TOKEN` (серверный JWT с правами записи, чтения и удаления
объектов этого бакета). При запуске staging передайте эти параметры через
подключённый Spring config tree. Храните токен в серверных секретах.
Новые облачные ресурсы для реализации не требовались.

В бакете хранится JPEG без метаданных. Путь содержит UUID заведения и UUID
фото. Spring проверяет ссылку опубликованного предложения перед публичной
выдачей. Защищённый предпросмотр проходит через OIDC. Загрузка ограничена
4 МБ, 20 Мп и 8000 пикселями по длинной стороне. Для вывода размер уменьшается
до 1600 пикселей по длинной стороне, а Next.js подбирает размер под экран.
Замена создаёт новый URL. Почасовая уборка повторно проверяет ссылки и
удаляет неиспользуемые объекты старше 24 часов. Резервируйте бакет вместе с БД.

[Supabase Storage HTTP API](https://supabase.com/docs/reference/self-hosting-storage/retrieve-an-object)

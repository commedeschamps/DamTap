# Backend hardening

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

### Local evidence

The 22-second before/after runs used Java 17, PostgreSQL 17.10, Node 24 and the default
10-connection pool on the same macOS host. Each mode and revision completed 220
catalogue reads and 44 bookings with zero transport or HTTP errors. The database
recorded 44 reservations and 44 stock decrements per run. Timings include cold requests.

| Strategy | Catalogue p95/p99 before → after | Booking p95/p99 before → after |
| -------- | -------------------------------- | ------------------------------ |
| Static   | 30/62 → 29/58 ms                 | 14/197 → 15/196 ms             |
| Dynamic  | 151/195 → 146/167 ms             | 8/222 → 7/198 ms               |

The cleanup selection used a sequential scan on a synthetic 100,000-reservation
sample with 100 digests. Its local execution time fell from 2.14 ms to 0.13 ms
with the partial index. The API runs are smoke comparisons. They do not establish
staging capacity or a price-strategy latency improvement.

The local staging-profile smoke test used PostgreSQL TLS, distinct database roles,
mounted credentials and a synthetic HTTPS issuer. It verified cached keys during a
JWKS outage, 503 for an unverifiable rotated key, and recovery after the key returned.
A PostgreSQL restart produced 503 and readiness DOWN while liveness stayed up. A
committed booking replayed with the original ID and stock was decremented once.

## Rollout blockers

Verify the built container and its secret mounts on the staging host. Use the actual
staging database certificate, isolated OIDC realm, callback and signing-key rotation
policy. Run the 10-minute workloads in both pricing modes, verify alert delivery,
and rehearse a restore from the staging backup before deciding production pool
limits or rollout timing.

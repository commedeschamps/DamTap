# DamTap backend

Java 17 / Spring Boot modular marketplace API. Frontend integration remains separate.

```sh
./mvnw verify
./mvnw spring-boot:run
```

From the repository root, `make dev` uses [local PostgreSQL](../docs/backend/DATABASE.md#local-postgresql). Direct `./mvnw spring-boot:run` defaults to the H2 compatibility profile. Customer/admin writes require configuration. Deployment selects `prod` and requires trusted OIDC issuer and audience.

```sh
./mvnw spring-boot:run -Dspring-boot.run.profiles=postgres
./mvnw -Ppostgres-it verify  # requires Docker or explicit disposable PostgreSQL test database
./mvnw spotless:apply
```

From repository root, configure a local .env from .env.example and run docker compose up --build. No credentials are supplied by the project. Existing databases are never automatically moved to PostgreSQL.

Read [development](../docs/backend/DEVELOPMENT.md), [architecture](../docs/backend/ARCHITECTURE.md), [API](../docs/backend/API.md), [database migration](../docs/backend/DATABASE.md), [security](../docs/backend/SECURITY.md), [testing](../docs/backend/TESTING.md), [audit](../docs/backend/AUDIT.md), and [engineering report](../docs/backend/REPORT.md). Three time-limited reviewed Spring dependency advisories remain; do not describe this deployment as production-ready.

`./mvnw verify` now also enforces SpotBugs/FindSecBugs, curated PMD/CPD, Maven Enforcer and measured line/branch JaCoCo thresholds. See [quality commands and baseline](../docs/engineering/CODE_QUALITY.md) and [exact static-analysis exceptions](../docs/engineering/STATIC_ANALYSIS.md). Ordinary coverage is under target/site/jacoco, PostgreSQL-only coverage under target/site/jacoco-it. No business logic is excluded from coverage.

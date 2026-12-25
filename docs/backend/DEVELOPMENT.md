# Development and deployment

Use Java 17 (tested 17.0.19) and the checked-in Maven Wrapper 3.9.9. Newer JDKs are not the verified CI target. No global Maven install is needed. On macOS select Java 17 before running commands (`export JAVA_HOME=$(/usr/libexec/java_home -v 17)`).

```sh
cd backend
./mvnw verify
./mvnw spring-boot:run
```

Running Maven directly uses the H2 compatibility profile by default. It serves
127.0.0.1:8080, preserves the H2 file at `./data/damtap`, and seeds only an empty
catalogue. Swagger UI is available at `/swagger-ui/index.html`. `npm run dev`
starts Next.js independently and reads the configured backend.

For PostgreSQL, create a separate fresh DB and export DB_URL, DB_USER, DB_PASSWORD in your shell; then:

```sh
./mvnw spring-boot:run -Dspring-boot.run.profiles=postgres
```

Use [local PostgreSQL](DATABASE.md#local-postgresql) for `make dev`, optional
fixtures and database operations. To run both the DB and API in containers, use
the same local `.env` and run from the repository root:

```sh
docker compose up --build
```

Compose binds the API on host loopback port 8080 and PostgreSQL on host loopback
port 55432 by default. The API container uses the `postgres` profile and runs
Flyway on startup. Configure a trusted OIDC provider for authenticated operations.

Deployment uses `SPRING_PROFILES_ACTIVE=prod`, mandatory DB/OIDC settings and ingress HTTPS. prod includes postgres; it disables Swagger/demo seed, uses structured console logs and validates schema. An empty ADMIN_API_KEY intentionally leaves administrative APIs disabled. Never use dev, Hibernate update or H2 in prod. Dev rejects PostgreSQL URLs so an accidentally exported DB_URL cannot silently enable Hibernate update there. Provision a separate migration role/runtime role if operational requirements require it; currently startup Flyway and runtime use the same DB credentials. Credentials need schema creation/upgrade privileges in a fresh install. Remote PostgreSQL should use certificate-verified TLS in DB_URL.

| Setting                                     | Default / purpose                                         |
| ------------------------------------------- | --------------------------------------------------------- |
| DB_URL / DB_USER / DB_PASSWORD              | H2 defaults only in dev; mandatory PostgreSQL credentials |
| SERVER_ADDRESS / PORT                       | 127.0.0.1 / 8080; container/prod binds 0.0.0.0            |
| CUSTOMER_JWT_ISSUER / CUSTOMER_JWT_AUDIENCE | empty disables customer operations; prod requires both    |
| ADMIN_API_KEY                               | empty disables admin operations                           |
| ALLOWED_ORIGINS                             | empty; exact comma-separated HTTP(S) origins              |
| PUBLIC_WRITE_LIMIT / GLOBAL_WRITE_LIMIT     | 30 / 300 per minute                                       |
| ADMIN_ATTEMPTS_LIMIT / MAX_BODY_BYTES       | 120 / 16384                                               |
| DB_POOL_MAX / DB_POOL_MIN                   | 10 / 2; acquisition timeout 5s                            |
| SEED_DEMO                                   | H2 launcher only, defaults to true for `dev`              |
| BACKEND_PROFILE / DB_NAME / DB_PORT         | Compose defaults to `postgres` / `damtap` / `55432`       |

`./mvnw spotless:apply` formats Java; verify checks formatting. Architecture checks run with normal tests. `.github/workflows/backend.yml` runs Java 17 tests, PostgreSQL via Testcontainers, formatting, runtime OSV audit, Compose validation and image build. It also runs weekly. The workflow has not been executed remotely in this session; no branch was pushed or merged.

See [DATABASE.md](DATABASE.md) before importing existing data, [OIDC_AND_HOSTING.md](OIDC_AND_HOSTING.md) for local Keycloak OIDC and free cloud hosting options, [TESTING.md](TESTING.md) for verification, and [SECURITY.md](SECURITY.md) for reviewed dependency advisories.

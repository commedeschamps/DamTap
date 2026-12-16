# Development and deployment

Use Java 17 (tested 17.0.19) and the checked-in Maven Wrapper 3.9.9. Newer JDKs are not the verified CI target. No global Maven install is needed. On macOS select Java 17 before running commands (`export JAVA_HOME=$(/usr/libexec/java_home -v 17)`).

```sh
cd backend
./mvnw verify
./mvnw spring-boot:run
```

Default dev profile serves 127.0.0.1:8080 with persistent H2 at ./data/damtap, seeds once only if empty, preserves expiry/stock on restart, and keeps admin/customer writes disabled until configured. Do not run multiple processes on the same H2 file. Swagger UI: http://127.0.0.1:8080/swagger-ui/index.html. Frontend remains independently runnable with npm run dev and uses mocks.

For PostgreSQL, create a separate fresh DB and export DB_URL, DB_USER, DB_PASSWORD in your shell; then:

```sh
./mvnw spring-boot:run -Dspring-boot.run.profiles=postgres
```

Spring does not automatically load root .env files. Compose does. Copy .env.example to .env and replace database user/password, then run from repository root:

```sh
docker compose up --build
```

Compose keeps PostgreSQL in a persistent named volume, waits for DB health, exposes backend only on host loopback port 8080 and does not publish a DB port. It defaults to the postgres profile; public read-only catalogue works while missing OIDC keeps customer operations unavailable. A fresh PostgreSQL catalogue is empty and demo seeding is disabled. Create offers with the admin API after configuring an admin key. Use a real provider for customer operations. `docker compose down` retains data; deleting the volume destroys it and is not part of normal shutdown. Container runs as the damtap user with Java 17 JRE, a multi-stage build and readiness health check. This session validated Compose syntax but could not build/run Docker images because the daemon was unavailable.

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
| SEED_DEMO                                   | true only in dev; postgres/prod always false              |
| BACKEND_PROFILE / DB_NAME                   | Compose-only selection, postgres / damtap                 |

`./mvnw spotless:apply` formats Java; verify checks formatting. Architecture checks run with normal tests. `.github/workflows/backend.yml` runs Java 17 tests, PostgreSQL via Testcontainers, formatting, runtime OSV audit, Compose validation and image build. It also runs weekly. The workflow has not been executed remotely in this session; no branch was pushed or merged.

See [DATABASE.md](DATABASE.md) before importing existing data, [TESTING.md](TESTING.md) for verification, and [SECURITY.md](SECURITY.md) for reviewed dependency advisories.

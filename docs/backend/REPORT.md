# DamTap backend refactoring — engineering report

Date: 2026-12-06 (Asia/Almaty). Branch: `refactor/backend-foundation`. Base: local main `dc413e4`. This is a verified backend foundation with explicit remaining deployment/security work, not a production-readiness certification.

## 1. Initial assessment

The project had a real Spring Boot 3.5.16 backend despite older AGENTS language saying there was no backend. All 16 original Java production files and four test classes were read, along with resources/schema mappings, Maven/wrapper, README/PRODUCT, frontend offer/reservation contracts, CI and Git state. No extra relevant Java/Spring skill was available or needed. No unrelated changes existed. Local main already carried a Next.js security update; it was preserved. A read-only remote check confirmed both remote main and remote refactor/backend-foundation still point to ee97abd, whose backend is identical to the local base. No remote branch was overwritten.

Baseline on Java 17: 20 tests, **5 failed**. Valid offer creation rejected existing /images/food asset paths. Fixing the regex restored all 20 without weakening assertions. Existing OIDC/ownership/admin/body-limit/row-lock protections were meaningful and were preserved. No baseline security test demonstrated overselling or an ownership bypass.

## 2. Problems found

[AUDIT.md](AUDIT.md) records severity, affected components, verified observations and assumptions. Main issues: mixed business responsibilities, all catalogue filtering/sorting in memory, potential lazy allergen N+1, no migration history/DB quantity-price checks, no PostgreSQL integration verification, no backend CI, coarse/inconsistent problem bodies, limited operational visibility and overly mutable entity fields. Baseline duplicate-key SQL logging exposed applicant identifiers. External deployed schemas/data and provider behavior were unknown; the checkout had no existing backend/data directory.

The first OSV scan after adding runtime dependencies found six advisories across five packages. Three compatible dependency upgrades were applied; three Spring advisories remain explicitly reviewed and reported (section 7), rather than described as patched.

## 3. Architecture before and after

Before: one flat package, ApiController, ApiModels and MarketplaceService connected directly to all repositories/entities; one H2 configuration with Hibernate update.

After: one deployable modular monolith with feature services, thin controllers, immutable feature DTO records, private entity state and enforced repository ownership. ReservationService explicitly depends on offer inventory access and pricing. Domain methods guard eligibility/stock and monetary bounds. Small feature packages avoid artificial api/application/domain/infrastructure layers, unused interfaces and empty user/analytics modules. [ARCHITECTURE.md](ARCHITECTURE.md) contains module and reservation diagrams; [DATABASE.md](DATABASE.md) contains the ER diagram; [SECURITY.md](SECURITY.md) contains authentication flow.

## 4. Implemented changes

- Split offer catalogue/creation, reservations and partner onboarding into separate transaction-owning services and controllers.
- Replaced entity field exposure with controlled reads and guarded reservation inventory updates; public responses remain DTOs.
- Moved catalogue predicates, sort and page limits into SQL; batched ordered allergens without collection-join pagination.
- Added compatible paged catalogue/admin endpoints and sanitized coded Problem Details, including pre-controller auth/admission failures.
- Added PostgreSQL JDBC, versioned Flyway migrations, schema validation, integrity checks/indexes, isolated profiles and production/dev safety guards.
- Added the guarded static pricing boundary and nullable real initial-price/inventory metadata, without an invented pricing algorithm or historical data.
- Added typed request/CORS configuration, health/readiness, correlation IDs, structured prod logs, transaction completion metrics and SQL-log redaction by omission.
- Added architecture/configuration/pricing/API/security/migration/concurrency coverage, consistent Google Java formatting, runtime OSV review, multi-stage/non-root Dockerfile, Compose and backend CI.

## 5. Updated structure

```text
backend/
  pom.xml, mvnw, mvnw.cmd, Dockerfile, .dockerignore, README.md
  scripts/
    audit-dependencies.py
    reviewed-advisories.json
  src/main/java/kz/damtap/backend/
    DamTapApplication.java
    config/       # profile guards, request/CORS properties, OpenAPI
    offer/        # service, controller, records, entity, repository, SQL catalogue, seeder
    reservation/  # service, controller, records, entity, repository, transaction metrics
    partner/      # onboarding service/controller/records/entity/repository
    pricing/      # context/result, strategy interface, static strategy, service
    security/     # trusted OIDC, admin access, limiter and request guard
    shared/       # problems/page records, exception handling, request IDs, legacy health
  src/main/resources/
    application.properties
    application-{dev,test,postgres,prod}.properties
    db/migration/postgresql/
      V1__marketplace.sql
      V2__pricing_foundation.sql
  src/test/java/kz/damtap/backend/
    original API/security/admin/limiter regression suites (preserved)
    ArchitectureTest, LegacyH2CompatibilityTest
    PostgresIntegrationIT, PostgresSecurityIT, PostgresTestDatabase
    config/ProductionConfigurationTest
    pricing/PricingServiceTest
compose.yaml
.env.example
.github/workflows/backend.yml
docs/backend/{AUDIT,ARCHITECTURE,API,DATABASE,SECURITY,TESTING,DEVELOPMENT,REPORT}.md
docs/backend/adr/001..005
```

Configuration remains Spring properties rather than mechanically converting to YAML; profiles and environment behavior are explicit and tested.

## 6. Database changes and migration safety

V1 creates PostgreSQL offers/allergens/reservations/applications with foreign keys, price/stock/pickup/category checks, uniqueness and query indexes. V2 adds nullable initial marketplace price, minimum price and initial inventory, with constraints and no fabricated backfill. New offers capture actual initial values and a conservative floor equal to initial price; legacy inputs remain unknown and current price acts as a safe static floor. Confirmed reservation prices are never rewritten.

Flyway/validate run in postgres/prod; clean and automatic baseline are disabled. Default dev retains H2 update only and now rejects PostgreSQL URLs. A synthetic old H2 file was upgraded and its price/stock preserved. A populated PostgreSQL V1 schema was migrated to V2 and data/unknown history verified. These tests do **not** mean any user's existing database was migrated. Actual migration requires backup/restore rehearsal, separate target import, identity/price/inventory reconciliation and acceptance. Rollback limitations are documented; no destructive automatic rollback/import is supplied.

## 7. Security improvements and remaining advisories

JWT signature/issuer/audience/expiry/subject validation, owner filters, verified-email matching, fail-closed missing configuration, constant-time admin key and request admission/body protections remain. No user-supplied role claim grants privilege; partner restaurant ownership APIs are not invented. Prod requires external DB/OIDC settings, migration/validation and disabled demo seed. CORS defaults to denying cross-origin access and supports exact configured origins without cookie credentials. Only health monitoring is exposed; raw SQL errors are no longer logged.

Runtime library fixes: Commons Lang 3.18.0, Log4j 2.25.6, PostgreSQL JDBC 42.7.15. Final OSV scan: **98 runtime packages**, **3 advisories across 2 Spring packages**, **0 unreviewed/expired findings**. The remaining GHSA-549f-4rpc-3rw9, GHSA-j9f9-w8pj-32f8 and GHSA-pc63-qcmh-9cmg concern rendering APIs absent from current application entrypoints. ArchUnit prohibits those API dependencies. Exact coordinate/version exceptions are visible in scanner output/report and expire **2027-01-15**. They are not patches. [SECURITY.md](SECURITY.md) links vendor evidence and requires a supported Boot 4 migration or supported 6.2 patch. This is a source-level applicability assessment, not a general security guarantee.

## 8. API compatibility

Existing URLs, array result shapes, reservation fields, receipt privacy, status behavior and server-owned prices remain. Image validation now accepts paths already used by frontend fixtures. `/api/v2/offers` and `/api/admin/v2/partner-applications` add opt-in page envelopes with bounded size. Stable top-level error codes are additive; error details do not include internal failures. Framework CORS rejection still uses its standard 403 response. The frontend still uses mocks and has not been silently connected to checkout/auth. Missing backend subcategory/image-provenance metadata remains documented.

## 9. Tests and actual results

Environment: macOS arm64; Java 17.0.19; Maven Wrapper 3.9.9; H2 2.3.232; isolated Homebrew PostgreSQL 17.10. Maven dependencies were resolved from Maven Central using a temporary writable cache because the sandbox cannot write ~/.m2. Tests needing local sockets/JVM instrumentation ran with approved execution permissions. The test cluster used random local credentials and no user database. The packaged JAR was also started separately with a temporary H2 database and verified over HTTP; temporary application/database processes were stopped after validation.

| Verification                            | Actual result                                                                             |
| --------------------------------------- | ----------------------------------------------------------------------------------------- |
| Original baseline                       | 20 tests, 5 failures, 0 errors                                                            |
| Image-path repair                       | 20 tests, 0 failures/errors                                                               |
| Final clean Maven build/package/verify  | success                                                                                   |
| Final Surefire suite                    | **46 tests, 0 failures/errors/skips**                                                     |
| Final PostgreSQL Failsafe suite         | **28 tests, 0 failures/errors/skips**                                                     |
| ArchUnit                                | 10 rules included in Surefire count                                                       |
| Spotless check                          | 51 Java files clean                                                                       |
| Packaged Java 17 JAR smoke test         | readiness UP; 8 seeded demo offers with valid price/stock in a separate temporary H2 file |
| Frontend npm test                       | **24 tests passed**; no frontend source changed                                           |
| Compose interpolation/config validation | passed with placeholder test credentials                                                  |
| Runtime OSV audit                       | completed: 98 packages; 3 reviewed, unpatched Spring advisories                           |
| git diff --check                        | passed                                                                                    |
| Docker image build/runtime              | not executed: daemon unavailable                                                          |
| Testcontainers launch path              | implemented for CI, not executed locally: daemon unavailable                              |
| Remote GitHub Actions                   | configured, not run/pushed in this session                                                |

Final build command (environment credentials supplied separately):

```sh
cd backend
./mvnw -Dmaven.repo.local=/private/tmp/damtap-m2 -Ppostgres-it clean verify   dependency:list -DincludeScope=runtime -DoutputFile=target/dependencies.txt
python3 scripts/audit-dependencies.py
```

Spotless was applied before the clean verification. The local test invocation supplied TEST_DB_URL/USER/PASSWORD for an isolated disposable database named damtap_refactor_test. PostgreSQL IT tests do not silently fall back to H2. Report XML remains in backend/target/surefire-reports and failsafe-reports; dependency-audit.json records scan timestamp and all reviewed findings. Production OIDC discovery/rotation and a real identity provider were not tested; signed test JWTs exercised validation behavior.

Critical PostgreSQL behaviors: one winner for the last portion; same-customer requests cannot race the quota; twelve distinct customers competing for three portions produce exactly three successful reservations and nine conflicts; rollback restores both inventory and reservations; snapshot prices survive offer price changes; constraints reject negative inventory/prices and invalid foreign keys; migrations rerun without data loss and upgrade populated V1 safely.

## 10. Performance evidence and limits

Filtering/sorting/page offset/limit now execute in SQL instead of loading every available offer into Java. For 12 offers, loading all allergen lists uses exactly **2 prepared statements**, asserted on both databases. No pre-refactor SQL count or production latency benchmark was recorded, so no invented percentage speedup is claimed. PostgreSQL indexes support stock/expiry/category/price and customer quota queries. Literal substring search remains scan-oriented; legacy array routes remain unbounded. Popular-offer writes serialize by design; larger-scale indexing/keyset/search/lock changes require measured load.

## 11. Decisions and trade-offs

Five [ADRs](adr/001-modular-monolith.md) document module packaging, PostgreSQL migration safety, the single offer-row lock, static pricing and identity/operations. A single DB transaction avoids distributed consistency machinery. Managed offer access is an explicit internal coupling; domain creation inputs and shared HTTP errors remain pragmatic coupling. Nullable history protects legacy data semantics. Compatibility endpoints preserve current consumers at the cost of retaining unbounded list routes. Metrics remain internal instead of exposing sensitive management endpoints. Spring major migration is separate and time-bound rather than mixing unsupported Spring 7 jars into Boot 3.

## 12. Remaining debt

- Resolve the three Spring advisories through supported framework versions before exception expiry.
- Integrate a real provider/frontend flow; design restaurant membership and trusted PARTNER/ADMIN authorization before exposing management operations.
- Add scoped reservation idempotency, payment/order lifecycle and cancellation/refund behavior before commerce integration.
- Rehearse actual legacy export/import and backup restore; separate migration/runtime DB credentials if required operationally.
- Add production ingress/client rate enforcement, verified DB TLS, secret rotation and monitoring export/access policies.
- Migrate clients to page endpoints and retire unbounded arrays; add only measured search/index improvements.
- Implement approved price floors/history/policy versioning and collect real demand/sales signals before dynamic strategies.

## 13. Blockers and unverified assumptions

Docker daemon was unavailable; no image/runtime/Testcontainers or remote CI success is claimed. PostgreSQL behavior was nevertheless verified against a real local PostgreSQL server. External schemas, identities, deployed frontend consumers and infrastructure were unavailable; no user data migration or production release was attempted. Dependency review scope is runtime Maven coordinates in OSV, not every scanner/container/plugin. University-project scope does not make these deployment gates disappear.

## 14. Running the updated backend

Java 17, `cd backend`, then `./mvnw verify` and `./mvnw spring-boot:run` for local H2. Default customer/admin writes remain disabled until configured. For fresh PostgreSQL export DB_URL/DB_USER/DB_PASSWORD and use `-Dspring-boot.run.profiles=postgres`; production selects prod and additionally requires trusted OIDC issuer/audience. Dev Swagger is `/swagger-ui/index.html`. Compose is configured through a local .env with replacement credentials, then `docker compose up --build` at repository root. See [DEVELOPMENT.md](DEVELOPMENT.md) for all settings and safe shutdown/migration notes.

## 15. Dynamic pricing next steps

Define validated business objectives, food-safety cutoff, partner-approved floors and rounding policy. Add an audited floor/current-price update use case that takes the existing offer lock. Persist price changes with strategy/policy version and effective time, collect actual realized reservation/sales events and preserve historical snapshots. Implement time/inventory strategies behind PricingStrategy with fixed-Clock tests and offline/shadow comparison. Add demand/history only when real data supports it. Keep static pricing active until acceptance criteria and evaluation justify rollout.

## 16. Changed files and Git commits

All implementation work is local to refactor/backend-foundation; no push, force-push, reset or merge was performed. The base Next.js security commit and unrelated worktrees were preserved. Phase commits:

```text
57fdb2a fix(backend): accept existing food image paths and record audit
74a3736 refactor(backend): separate marketplace business modules
f8a098b refactor(api): query catalogue in SQL and standardize problem responses
407b1f8 feat(database): add verified PostgreSQL migrations and integration profile
6f3c8ba feat(pricing): introduce guarded static pricing boundary and price metadata
667a68b feat(backend): add observability and enforce architecture boundaries
9d4ec02 fix(security): patch runtime dependencies and gate reviewed advisories
25e7fc0 chore(ci): configure backend verification and container workflows
```

The final documentation commit adds this report and reconciles README/API/security/testing/migration guidance. Retrieve its hash with `git log -1`; a commit cannot embed its own hash. Complete changes relative to the local original base:

```sh
git diff --name-status dc413e4..refactor/backend-foundation
git log --reverse --oneline dc413e4..refactor/backend-foundation
```

Changed-file inventory (removed original flat-package classes are included):

```text
.env.example
.github/workflows/backend.yml
README.md
backend/.dockerignore
backend/Dockerfile
backend/README.md
backend/pom.xml
backend/scripts/audit-dependencies.py
backend/scripts/reviewed-advisories.json
backend/src/main/java/kz/damtap/backend/AdminAccess.java
backend/src/main/java/kz/damtap/backend/ApiController.java
backend/src/main/java/kz/damtap/backend/ApiExceptionHandler.java
backend/src/main/java/kz/damtap/backend/ApiModels.java
backend/src/main/java/kz/damtap/backend/ApiRequestGuard.java
backend/src/main/java/kz/damtap/backend/CustomerSecurity.java
backend/src/main/java/kz/damtap/backend/DamTapApplication.java
backend/src/main/java/kz/damtap/backend/DemoData.java
backend/src/main/java/kz/damtap/backend/MarketplaceService.java
backend/src/main/java/kz/damtap/backend/Offer.java
backend/src/main/java/kz/damtap/backend/OfferRepository.java
backend/src/main/java/kz/damtap/backend/PartnerApplication.java
backend/src/main/java/kz/damtap/backend/PartnerApplicationRepository.java
backend/src/main/java/kz/damtap/backend/Reservation.java
backend/src/main/java/kz/damtap/backend/ReservationRepository.java
backend/src/main/java/kz/damtap/backend/WriteRateLimiter.java
backend/src/main/java/kz/damtap/backend/config/CorsProperties.java
backend/src/main/java/kz/damtap/backend/config/DevelopmentConfiguration.java
backend/src/main/java/kz/damtap/backend/config/OpenApiConfiguration.java
backend/src/main/java/kz/damtap/backend/config/ProductionConfiguration.java
backend/src/main/java/kz/damtap/backend/config/RequestLimits.java
backend/src/main/java/kz/damtap/backend/config/WebConfiguration.java
backend/src/main/java/kz/damtap/backend/offer/DemoData.java
backend/src/main/java/kz/damtap/backend/offer/Offer.java
backend/src/main/java/kz/damtap/backend/offer/OfferCatalogue.java
backend/src/main/java/kz/damtap/backend/offer/OfferController.java
backend/src/main/java/kz/damtap/backend/offer/OfferModels.java
backend/src/main/java/kz/damtap/backend/offer/OfferRepository.java
backend/src/main/java/kz/damtap/backend/offer/OfferService.java
backend/src/main/java/kz/damtap/backend/partner/PartnerApplication.java
backend/src/main/java/kz/damtap/backend/partner/PartnerApplicationRepository.java
backend/src/main/java/kz/damtap/backend/partner/PartnerApplicationService.java
backend/src/main/java/kz/damtap/backend/partner/PartnerController.java
backend/src/main/java/kz/damtap/backend/partner/PartnerModels.java
backend/src/main/java/kz/damtap/backend/pricing/PricingContext.java
backend/src/main/java/kz/damtap/backend/pricing/PricingResult.java
backend/src/main/java/kz/damtap/backend/pricing/PricingService.java
backend/src/main/java/kz/damtap/backend/pricing/PricingStrategy.java
backend/src/main/java/kz/damtap/backend/pricing/StaticPricingStrategy.java
backend/src/main/java/kz/damtap/backend/reservation/Reservation.java
backend/src/main/java/kz/damtap/backend/reservation/ReservationController.java
backend/src/main/java/kz/damtap/backend/reservation/ReservationMetrics.java
backend/src/main/java/kz/damtap/backend/reservation/ReservationModels.java
backend/src/main/java/kz/damtap/backend/reservation/ReservationRepository.java
backend/src/main/java/kz/damtap/backend/reservation/ReservationService.java
backend/src/main/java/kz/damtap/backend/security/AdminAccess.java
backend/src/main/java/kz/damtap/backend/security/ApiRequestGuard.java
backend/src/main/java/kz/damtap/backend/security/CustomerSecurity.java
backend/src/main/java/kz/damtap/backend/security/WriteRateLimiter.java
backend/src/main/java/kz/damtap/backend/shared/ApiExceptionHandler.java
backend/src/main/java/kz/damtap/backend/shared/ApiProblems.java
backend/src/main/java/kz/damtap/backend/shared/BusinessErrors.java
backend/src/main/java/kz/damtap/backend/shared/HealthController.java
backend/src/main/java/kz/damtap/backend/shared/PageResponse.java
backend/src/main/java/kz/damtap/backend/shared/RequestCorrelationFilter.java
backend/src/main/resources/application-dev.properties
backend/src/main/resources/application-postgres.properties
backend/src/main/resources/application-prod.properties
backend/src/main/resources/application-test.properties
backend/src/main/resources/application.properties
backend/src/main/resources/db/migration/postgresql/V1__marketplace.sql
backend/src/main/resources/db/migration/postgresql/V2__pricing_foundation.sql
backend/src/test/java/kz/damtap/backend/AdminDisabledTest.java
backend/src/test/java/kz/damtap/backend/ApiIntegrationTest.java
backend/src/test/java/kz/damtap/backend/ArchitectureTest.java
backend/src/test/java/kz/damtap/backend/LegacyH2CompatibilityTest.java
backend/src/test/java/kz/damtap/backend/PostgresIntegrationIT.java
backend/src/test/java/kz/damtap/backend/PostgresSecurityIT.java
backend/src/test/java/kz/damtap/backend/PostgresTestDatabase.java
backend/src/test/java/kz/damtap/backend/SecurityRegressionTest.java
backend/src/test/java/kz/damtap/backend/WriteRateLimiterTest.java
backend/src/test/java/kz/damtap/backend/config/ProductionConfigurationTest.java
backend/src/test/java/kz/damtap/backend/pricing/PricingServiceTest.java
backend/src/test/java/kz/damtap/backend/security/WriteRateLimiterTest.java
compose.yaml
docs/backend/API.md
docs/backend/ARCHITECTURE.md
docs/backend/AUDIT.md
docs/backend/DATABASE.md
docs/backend/DEVELOPMENT.md
docs/backend/REPORT.md
docs/backend/SECURITY.md
docs/backend/TESTING.md
docs/backend/adr/001-modular-monolith.md
docs/backend/adr/002-postgres-migrations.md
docs/backend/adr/003-reservation-consistency.md
docs/backend/adr/004-static-pricing-boundary.md
docs/backend/adr/005-security-and-operability.md
```

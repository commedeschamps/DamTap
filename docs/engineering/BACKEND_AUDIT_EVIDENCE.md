# Backend audit evidence — 2026-12-11

Scope: production Java/resources, Maven configuration, backend tests, Dockerfile, workflows and existing backend/engineering ADRs. This audit changes no business code, dependencies, security policy or test thresholds. Findings below distinguish reproduced defects from proposed product/operations work.

## Actual architecture and versions

- Java target 17; executed Microsoft OpenJDK **17.0.19**. The shell default is OpenJDK 25.0.1; `make backend` correctly selects Java 17 on this Mac. Maven Wrapper distribution **3.9.9**, wrapper metadata 3.3.4 (`backend/.mvn/wrapper/maven-wrapper.properties`). Spring Boot parent **3.5.16**, Hibernate runtime **6.6.53.Final** (`backend/pom.xml:9`, verification startup log).
- Modular monolith: offer/catalogue, reservation, partner, pricing, security, shared and configuration packages. Controllers call services; services own transactions; JPA repositories persist aggregates. Reservation intentionally consumes exported `Offer`/`OfferService`, rather than requiring a new DDD framework. `backend/src/test/java/kz/damtap/backend/EngineeringArchitectureRules.java:118` constrains that boundary.
- PostgreSQL/Flyway V1–V4 create inventory checks/FKs, initial pricing values, price history and reservation lifecycle. Dev uses guarded H2; production requires PostgreSQL, Flyway, schema validation, disabled demo seeding and HTTPS customer issuer (`backend/src/main/java/kz/damtap/backend/config/ProductionConfiguration.java:10`). H2 remains a development/test tool, not evidence of PostgreSQL correctness.
- Pricing already includes optional `dynamic-markdown-v1` (`backend/src/main/java/kz/damtap/backend/pricing/DynamicMarkdownPricingStrategy.java:10`); default remains static (`backend/src/main/resources/application.properties:39`). No algorithm was added in this audit. Pricing quotes use injected Clock, whole-KZT integers, eligibility checks and price bounds (`PricingService.java:20`).

## Preserved, verified controls

- `ReservationService.java:37` creates reservations inside a write transaction, obtains offer row lock before availability/quota checks, then snapshots the server quote and decrements inventory atomically. `OfferRepository.java:12` uses `PESSIMISTIC_WRITE`; `OfferService.java:127` requires an existing transaction for lock access. Cancel/pickup follow the same offer-first lock order (`ReservationService.java:68`, `:86`).
- Reads/list/cancel use owner predicates (`ReservationRepository.java:11`, `:15`, `:19`); nullable legacy owner records are not exposed through owner lookups. Confirmed `Reservation.unitPrice` has no mutation setter, and ArchUnit rejects writes outside constructors.
- Customer JWT validates issuer, audience, expiry and bounded nonblank subject (`CustomerSecurity.java:81`). Unconfigured auth fails closed. No incoming identity header or cookie grants ownership. Partner registration requires matching verified email (`PartnerApplicationService.java:30`).
- Admin routes enforce separate constant-time key comparison, disabled when key absent (`AdminAccess.java:20`), both in request guard and controllers. `ApiRequestGuard.java:50` checks admin admission/authentication before JSON parsing, caps buffered body bytes including chunked input, and bounds per-process write admission.
- Open Session in View, H2 console and production docs are off. Errors use ProblemDetail and avoid SQL/PII messages. Correlation IDs are locally generated. PostgreSQL connection init imposes lock/statement timeouts. Actuator exposes health/readiness only by default.
- CI pins third-party actions by commit, uses `contents: read` and nonpersistent checkout credentials, retains PostgreSQL Testcontainers, OSV, image build, coverage/static analysis and report uploads. No remote protection/Ruleset was inspected or changed; configured CI is not proof of successful remote execution.

## Reproduced defects

### BE-01 · P1 · Dynamic catalogue filters use a different price than the response

**Evidence:** `backend/src/main/java/kz/damtap/backend/offer/OfferCatalogue.java:34` sorts by persisted `price`, `:38` uses that base for discount sorting, and `:104` applies `maxPrice` to that base. `OfferService.java:123` replaces it with `pricing.effectivePrice(...)` when constructing the response. Existing dynamic test checks maxPrice=1000 on base=1000, effective=600, so it misses a threshold between them (`DynamicPricingIntegrationTest.java:65`).

**Observed:** an isolated fresh H2 process with `app.pricing.strategy=dynamic`, a 1000-KZT base, 500 minimum, 2000 retail, four portions, pickup start 11,400 seconds ago and expiry 3,000 seconds ahead returned **price=600** on creation. `GET /api/v2/offers?maxPrice=700` returned **totalElements=0, items=[]**. Only the filter defect was reproduced; sort/discount disagreement follows directly from the same persisted-price expressions. Static default is unaffected.

**Proposed solution:** first define consistent effective-price filtering/sorting/count semantics at one evaluation instant, then implement within the existing strategy boundary and SQL pagination design. Do not fix by sorting a single page in memory. **Complexity:** medium/high. **Acceptance/verification:** fixed-Clock tests with two offers whose base/effective orders differ; thresholds below/between/above effective/base values; category counts and page totals agree; PostgreSQL integration and snapshot/locking regressions pass.

### BE-02 · P2 · Generated admin pickup security contract is incorrect

**Evidence:** `backend/src/main/java/kz/damtap/backend/reservation/ReservationController.java:15` declares class-level customer bearer security; admin pickup adds method annotation at `:50`. Generated `/v3/api-docs` for `/api/admin/reservations/{id}/pickup` actually contains `security: [{customerBearer: []}]` and omits `adminKey`. Runtime still enforces `X-Admin-Key` at `:54` and in the request guard; this is an API contract defect, not an observed authorization bypass. Existing OpenAPI regression checks customer reservation and admin offer creation, but not pickup (`ApiIntegrationTest.java:384`).

**Proposed solution:** declare security requirements at the appropriate operation scope and assert generated security for every admin/customer operation. **Complexity:** small. **Acceptance/verification:** generated admin pickup schema requires `adminKey`; bearer-only pickup remains rejected; key-authenticated pickup succeeds; contract test detects regression.

### BE-03 · P3 · Accepted pricing ADR describes an outdated implementation

**Evidence:** `docs/backend/adr/004-static-pricing-boundary.md:5` says “Ship StaticPricingStrategy only”; `DynamicMarkdownPricingStrategy.java:10` and `DynamicPricingIntegrationTest.java:25` prove an optional dynamic implementation is already present. This can misdirect future agent work even though static remains the default.

**Proposed solution:** supersede or amend the ADR with implemented opt-in policy, price-history semantics and remaining catalogue limitation. **Complexity:** small. **Acceptance/verification:** ADR and product configuration agree; no default/algorithm changes.

## Proposed improvements, not demonstrated defects

| ID / priority | Evidence and problem | Proposed work, complexity | Acceptance and verification |
|---|---|---|---|
| BE-04 / P1 before real purchase retries | `ReservationService.java:38` generates a new reservation per accepted request; `ReservationModels.ReservationInput` has offer/quantity only. A client retry after a lost response can reserve twice within the three-portion cap. The existing cap is not an idempotency contract. | Design owner-scoped request idempotency, durable uniqueness and payload replay/conflict rules. Medium. | Same-key concurrent retries yield one stock decrement and the same reservation; mismatched payload fails; restart and PostgreSQL tests preserve behavior. |
| BE-05 / P1 deadline | Fresh OSV scan finds three already-reviewed advisories in Spring Framework 6.2.19. Exceptions expire 2027-01-15; dependencies are unpatched. | Reassess vendor fixes and exact entrypoint applicability, then plan a separately authorized compatible upgrade. Medium. | No expired/unreviewed advisories; precise exception evidence if still necessary; `make check`, PostgreSQL/security regressions pass. Do not extend expiry automatically. |
| BE-06 / P2 | `OfferController.java:28` legacy catalogue and `ReservationRepository.java:15` owner history return unbounded lists; v2 catalogue already bounds page/size. `OfferService.java:49` performs one count per category plus total and district queries. | Deprecate/cap legacy catalogue compatibly, page owner history, measure representative PostgreSQL EXPLAIN/query counts before indexes or count aggregation. Medium. | Agreed payload/query/latency budgets at realistic volume; no contract break; deterministic pagination; tests of large histories. |
| BE-07 / P2 before replicas | `WriteRateLimiter.java:9` is explicitly per-process, keyed on remote address; forwarding headers are disabled in properties. This is a sound local bound, not a deployment-wide rate policy. | Decide trusted ingress and global admission controls when deployment topology is known. Medium. | Replicated/proxied load tests enforce the documented limit, spoofed forwarding headers cannot bypass it, memory remains bounded. |
| BE-08 / P2 | `ReservationMetrics.java:13` has useful transaction counters, but `application.properties:27` exposes health only and POM has no remote metrics registry. Production structured logging exists; alerts/export/recovery are not demonstrated. | Choose a private metrics export/alert path, SLOs, trace-safe diagnostics and database backup/restore drill. Medium. | Nonpublic authorized telemetry, actionable reservation failure/latency alerts and a measured restore exercise; no PII in labels. |
| BE-09 / P2 | OSV scanner parses runtime compile/runtime coordinates only (`backend/scripts/audit-dependencies.py:15`); Dockerfile bases and postgres:17-alpine test image use mutable tags. Build/test dependencies and container CVEs are outside current scanner scope. | Add pinned image review/update policy, SBOM/image and build dependency assessment compatible with Java/TypeScript. Medium. | Reproducible image identity; scanner failures are explicit; no broad suppressions or production credentials. |
| BE-10 / P3 | No scheduled jobs or reservation-expiration state exists; statuses are ACTIVE/CANCELLED/PICKED_UP. Current catalogue and reserve checks already enforce expiry through Clock. | Define no-show/expiry and pickup-window business rules before choosing scheduled tasks or retention changes. Medium. | Approved lifecycle ADR and fixed-Clock boundary/concurrency tests. Absence of a scheduler alone is not a defect and does not justify adding one. |

Relevant skill families: Boot 3.5 transactional/JPA/API contract/security/observability verification, upstream OpenAPI generation, SQL optimization, idempotency, ADRs, systematic debugging and verification-before-completion. Exact installed identifiers and revisions belong in `AGENT_SKILLS.md`; this evidence does not imply uninstalled skills were executed.

## Measured baseline

Executed on 2026-12-11; repository source unchanged by commands.

| Check | Actual result |
|---|---|
| `make backend` inside sandbox | Failed from environment: Mockito external JVM attachment and localhost test socket binding; 80 tests, 34 errors, zero assertion failures. Not classified as a source defect. |
| Identical `make backend` with approved sandbox escalation | **PASS**, clean verify, 80 tests, 0 failures/errors/skips, ~21 seconds. Java 17.0.19, Maven 3.9.9. |
| ArchUnit | **19 architecture checks pass**, included in the ordinary suite; bad-code architecture regression fixtures also pass. |
| Formatting / Enforcer / SpotBugs + FindSecBugs / PMD + CPD / JaCoCo thresholds | **PASS** in the same clean verification. No new suppressions. |
| Backend JaCoCo overall | **91.06% lines (744/817), 77.34% branches (256/331)**. |
| Pricing | **97.01% lines (65/67), 83.93% branches (47/56)**. |
| Reservations | **98.32% lines (117/119), 77.78% branches (14/18)**. |
| Security | **90.14% lines (128/142), 83.75% branches (67/80)**. |
| Offers | **93.12% lines (298/320), 82.61% branches (95/115)**. |
| Fresh backend OSV | **98 runtime packages**, two affected packages, three documented time-limited advisories, **0 unreviewed/expired findings**. This is policy pass, not absence of vulnerabilities. |
| PostgreSQL integration / Docker image | **Not run**: Docker daemon socket absent and no explicit disposable TEST_DB_URL supplied. No fallback to H2 and no user DB used. Existing historical reports are not fresh evidence. |
| Runtime reproduction | BE-01 filter result and BE-02 generated OpenAPI reproduced with packaged JAR, isolated H2 and localhost 18082; process stopped afterwards. |

Coverage source: `backend/target/site/jacoco/jacoco.xml`; test reports: `backend/target/surefire-reports/`; OSV details: `backend/target/dependency-audit.json`. These ignored build artifacts are available locally but may be replaced by later builds. Session logs: `/tmp/damtap-agent-backend-verify.log`, `/tmp/damtap-agent-backend-verify-unsandboxed.log`, `/tmp/damtap-agent-backend-osv.log`, `/tmp/damtap-backend-repro-result.json`. The reproduction script at `/tmp/damtap-backend-repro.py` explicitly uses only an in-memory database and terminates its process in `finally`.

No P0 backend defect was established. Passing ordinary tests does not establish production auth-provider interoperability, PostgreSQL semantics in this session, deployment readiness, or the absence of security vulnerabilities.

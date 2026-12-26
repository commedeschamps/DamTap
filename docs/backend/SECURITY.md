# Security model and limitations

Customer write/read-private operations use stateless OAuth2 resource-server JWT validation. OIDC discovery over HTTPS supplies trusted signing keys. Validators require expected issuer, configured audience, expiry presence/time, and a nonblank subject of at most 200 characters. Invalid signatures, wrong issuer/audience, expired/no-expiry/invalid-subject tokens and anonymous writes are regression-tested. Without issuer/audience, customer operations return 503; prod refuses missing mandatory identity settings. No local token issuer, default signing secret or authentication bypass exists.

```mermaid
sequenceDiagram
  participant U as Customer
  participant I as Trusted OIDC provider
  participant A as API
  participant D as Database
  U->>I: identity verification / sign-in
  I-->>U: signed JWT with iss, aud, sub, exp
  U->>A: Authorization: Bearer JWT
  A->>I: HTTPS discovery / signing key retrieval and refresh
  A->>A: verify signature and claims
  A->>D: owner-filtered resource query
  A-->>U: own DTO or generic 404
```

No provider role claims are mapped. CUSTOMER describes authenticated buyer capabilities; PARTNER and ADMIN are planned authorization concepts, not roles users can self-assert. Admin endpoints keep the existing environment-supplied API key and constant-time comparison; empty key disables them. A bearer token with an arbitrary ADMIN/PARTNER claim grants no admin capability. Onboarding requires matching email and boolean email_verified=true from the trusted provider. Partner/application ownership never grants restaurant management rights. Before adding partner operations, create a restaurant membership model, verify representation, and scope every offer/order query to approved membership. Migrate administration to trusted provider authorization separately after verifying claim provenance.

Reservations are queried by both ID and subject, preventing resource enumeration across accounts. Null legacy owners are inaccessible. Offer locks serialize quota and inventory. Price snapshots originate from the pricing service, never input. Strict request records and unknown-field rejection prevent mass assignment. JPA Criteria/JPQL use parameters, and wildcard escaping preserves literal substring semantics.

Request protection preserves bounded per-process rate windows, a 10,000-entry identity cache, positive configured limits, body cap before JSON decoding (including chunked requests), admin admission/key verification before body parsing, and no trust of X-Forwarded-For/Forwarded. Default cap is 16 KiB; configurable range 1 KiB..1 MiB. Default limits: 30 public writes/peer/minute, 300 public writes/process/minute, 120 admin attempts/peer/minute. Quotas are not account-farm or DDoS protection. Proxy peers share limits; use authenticated/client-aware trusted ingress controls for a real deployment. Limiter state is not shared between replicas.

CORS denies cross-origin calls by default; ALLOWED_ORIGINS accepts exact HTTP(S) origins, not wildcard patterns. It allows customer GET/POST/OPTIONS with Authorization/Content-Type and no cookie credentials. X-Admin-Key is deliberately absent from cross-origin allowed headers. CSRF is disabled only because authentication uses bearer headers, not cookies. Do not later add cookie authentication without revisiting CSRF. HTTPS termination, TLS verification for remote PostgreSQL, provider account verification, secret rotation and network policy remain deployment responsibilities.

Prod requires PostgreSQL credentials, HTTPS issuer/audience, Flyway, schema validation and disabled demo seed. Never publish real .env files; the example contains replacement text only. Do not log request headers/bodies or enable Hibernate bind logging. SQL exception detail logging is disabled because duplicate-key errors can expose applicant identities/emails. Request IDs are locally generated; structured prod logs include MDC. Actuator exposes health only without component details. Database metrics are internal and labels never contain customers or emails. Application fallback errors expose only generic text; unexpected server logs contain exception class, not its message or stack.

## Dependency review — 2026-12-06

The first OSV scan of the refactored runtime dependencies found five packages with six advisories. Remediated compatible dependencies: Commons Lang 3.17.0 → 3.18.0, Log4j API family 2.24.3 → 2.25.6, PostgreSQL JDBC 42.7.11 → 42.7.15. Existing Tomcat/Jackson security overrides are retained; no unsupported mixed Spring Framework major versions are introduced.

Three Spring advisories remain in Framework 6.2.19. Vendor fixes for 6.2 are enterprise-only; public fixes require Framework 7 (and a coordinated Spring Boot 4 migration). Current source uses JSON REST controllers, no XSLT view resolution, no EscapedErrors HTML rendering, and no functional SSE view fragments. This is an applicability assessment, not a patch or proof that the dependency is vulnerability-free. ArchUnit rejects app dependencies on those APIs; introducing a view/functional rendering workflow invalidates this assessment.

| Advisory            | Current assessment                      | Vendor reference                                                            |
| ------------------- | --------------------------------------- | --------------------------------------------------------------------------- |
| GHSA-549f-4rpc-3rw9 | No escaped binding-error HTML rendering | [EscapedErrors advisory](https://github.com/advisories/GHSA-549f-4rpc-3rw9) |
| GHSA-j9f9-w8pj-32f8 | No functional SSE fragment rendering    | [Spring CVE-2026-59313](https://spring.io/security/cve-2026-59313/)         |
| GHSA-pc63-qcmh-9cmg | No XsltView/implicit view-name workflow | [Spring CVE-2026-47884](https://spring.io/security/cve-2026-47884/)         |

`scripts/reviewed-advisories.json` scopes each exception to its exact coordinate/version/advisory and expires it on **2027-01-15**. Scanner reports every finding and exception; new, changed-version or expired findings fail CI. No blanket group/package suppression exists. Migrate to a supported Spring Boot 4 stack or obtain supported 6.2 patches before expiry; reevaluate now if the app grows view rendering. OSV is one public advisory source; a successful scan does not certify security, container images, build plugins or closed-source deployments. Provider production integration, penetration/load testing and infrastructure hardening remain unverified.

## Dependency review — 2026-12-26

Remediated Apache Tomcat `10.1.60 → 10.1.63` in `backend/pom.xml`, patching [GHSA-hjgg-fgrg-v37h](https://github.com/advisories/GHSA-hjgg-fgrg-v37h).

Six additional Spring Framework `6.2.19`, Spring Security `6.5.11`, and Spring Boot `3.5.16` advisories have no public OSS patch on the 3.5/6.2/6.5 branch (fixes require Spring Boot 4 / Framework 7 / Security 7 or commercial support). Each is scoped to its exact runtime coordinate and version in `backend/scripts/reviewed-advisories.json`, guarded by `ArchitectureTest`, and expires on **2027-01-15**:

| Advisory            | Affected coordinates                                                            | Current assessment                                                                                                                                                                            | Vendor / GitHub reference                                                |
| ------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| GHSA-96vf-qc2m-7q49 | `spring-beans:6.2.19`                                                           | Only `@ModelAttribute` target is flat scalar record `PeriodInput(LocalDate, LocalDate, UUID)` (no collections); writes use JSON `@RequestBody` with 16 KiB cap; guarded by `ArchitectureTest` | [GHSA-96vf-qc2m-7q49](https://github.com/advisories/GHSA-96vf-qc2m-7q49) |
| GHSA-53cv-4frm-9p27 | `spring-web:6.2.19`                                                             | Servlet/Tomcat runtime; WebFlux and Jetty reactive adapter absent; `org.springframework.web.reactive..` prohibited by `ArchitectureTest`                                                      | [GHSA-53cv-4frm-9p27](https://github.com/advisories/GHSA-53cv-4frm-9p27) |
| GHSA-cqhh-73qg-8434 | `spring-webmvc:6.2.19`                                                          | No `RouterFunction` or functional SSE endpoints; `org.springframework.web.servlet.function..` prohibited by `ArchitectureTest`                                                                | [GHSA-cqhh-73qg-8434](https://github.com/advisories/GHSA-cqhh-73qg-8434) |
| GHSA-qrf8-rpgm-gx6r | `spring-boot-actuator-autoconfigure:3.5.16`, `spring-boot-autoconfigure:3.5.16` | `EndpointRequest`/`PathRequest` prohibited by `ArchitectureTest`; explicit `/api/...` matchers and details-free `/actuator/health` only                                                       | [GHSA-qrf8-rpgm-gx6r](https://github.com/advisories/GHSA-qrf8-rpgm-gx6r) |
| GHSA-vj7f-9q44-g5xv | `spring-security-core:6.5.11`, `spring-security-web:6.5.11`                     | Stateless Nimbus OAuth2 JWT signature checks and `MessageDigest.isEqual` in `AdminAccess`; no Basic/form/digest/remember-me/cookie CSRF                                                       | [GHSA-vj7f-9q44-g5xv](https://github.com/advisories/GHSA-vj7f-9q44-g5xv) |
| GHSA-jvvm-h938-83p5 | `spring-security-web:6.5.11`                                                    | `ELRequestMatcher` prohibited by `ArchitectureTest`; only `@ModelAttribute` target is flat scalar record `PeriodInput(LocalDate, LocalDate, UUID)`                                            | [GHSA-jvvm-h938-83p5](https://github.com/advisories/GHSA-jvvm-h938-83p5) |

These entries are applicability assessments, not patches. Complete the Spring Boot 4 migration before **2027-01-15**.

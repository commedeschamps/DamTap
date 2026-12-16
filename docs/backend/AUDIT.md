# Backend audit — 2026-12-06

## Scope and baseline

Inspected all 16 production Java files, four test classes, Maven and wrapper configuration, resources, root README/PRODUCT/AGENTS, frontend offer/reservation types and API helper, Git history/branches/worktrees and CI. Working tree was clean. Local main dc413e4 is one commit ahead of origin/main. origin/refactor/backend-foundation has no backend differences from main; a local refactoring branch starts from main to preserve the security update. Available skills were reviewed: none supplies Java/Spring/database architecture instructions; no extra skill was needed or installed.

Java 17.0.19; Maven Wrapper 3.9.9. Baseline: **20 tests, 5 failures, 0 errors**. All five failures are valid offer creation rejected by image validation. Initial sandbox attempts could not write ~/.m2 or resolve Maven Central; actual baseline used a writable temporary Maven cache and approved network execution. Docker daemon unavailable. No backend/data directory exists in this checkout; no existing database was opened or changed. External deployments/data remain unknown.

## Verified findings

| Severity | Component                 | Finding                                                                                                        | Resolution plan                                                                  |
| -------- | ------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| High     | ApiModels.OfferInput      | Image regex rejects current /images/food assets; 5 baseline failures                                           | Permit the existing food directory, retain local asset restrictions              |
| High     | Database config           | Hibernate update only, no version history or DB check constraints                                              | Separate PostgreSQL/Flyway profile with validate; retain legacy H2 unchanged     |
| Medium   | MarketplaceService        | Catalogue, reservations and partner onboarding coupled                                                         | Feature services/controllers, explicit inventory access                          |
| Medium   | OfferRepository/catalogue | Loads every available offer before filtering/sorting                                                           | SQL filtering and sorting; compatible array endpoint plus bounded paged endpoint |
| Medium   | DTO mapping               | Lazy allergen collection accessed per result (potential N+1 from code inspection; no baseline SQL measurement) | Batch collection fetching and query-count regression test                        |
| Medium   | Entities                  | Package fields allow direct inventory mutation; no domain guard for negative quantities                        | Private state, guarded inventory operations, immutable response records          |
| Medium   | CI                        | Backend tests absent from CI                                                                                   | Java 17 verify, PostgreSQL integration job, optional dependency audit            |
| Medium   | Observability             | Static health only; no readiness/DB health/correlation ID                                                      | Actuator health and generated request IDs; no public metrics/details             |
| Medium   | Errors                    | Problem Details without stable codes; unhandled exceptions use framework fallback                              | Shared sanitized Problem Details, security/filter consistency                    |
| Medium   | Partner race              | Unique violation SQL logs can contain applicant/email values (observed in baseline)                            | Disable Hibernate SQL exception detail logging; keep generic 409 response        |
| Low      | API lists                 | Unbounded legacy array endpoints                                                                               | Add paginated alternatives; retain legacy contract for compatibility             |

## Existing protections to preserve

JWT signature, issuer, audience, expiry presence and subject validation; 503 when identity configuration absent; verified email matching; ownership-filtered reservation query; pessimistic offer lock serializing inventory and per-customer quota; server price snapshot; bounded write limiter; 16 KiB body cap including chunked input; constant-time admin key comparison before body parsing; strict unknown JSON property rejection. No verified overselling or ownership bypass found in baseline security tests.

## Assumptions / deployment gates

No trusted provider role mapping or restaurant ownership model exists: do not enable partner management APIs or trust arbitrary role claims. In-process limiter needs ingress enforcement for multi-instance deployments. Existing H2 data compatibility cannot be proved without a backup/export from its owner. No automatic H2-to-PostgreSQL migration or Flyway baselining is authorized by inference. PostgreSQL integration must run against a real server (Testcontainers in CI); H2 is not evidence of PostgreSQL locking behavior. Dependency vulnerability status requires a successful advisory scan, not compilation.

## Execution plan

1. Repair verified image validation defect and rerun existing tests.
2. Split feature services/controllers/DTOs and guard inventory; verify existing contracts.
3. Move catalogue work to SQL, add compatible pagination and centralized errors.
4. Introduce PostgreSQL/Flyway separately, profile configuration and migration documentation.
5. Preserve security/locking, add static pricing boundary and regression/architecture tests.
6. Add observability, Docker/CI/static checks, accurate documentation and final verification.

## Final disposition

The verified image defect is fixed; business modules, SQL catalogue/paging, batch allergen loading, PostgreSQL/Flyway profiles, domain inventory/price guards, architecture checks, health/correlation/metrics and backend CI/container definitions are implemented. Final clean verification: 46 ordinary tests and 28 real PostgreSQL tests passed without skips; frontend tests 24/24. Temporary legacy H2 file and populated PostgreSQL V1→V2 fixtures preserve data. No actual user database was migrated. Runtime OSV scan reports three exact time-limited Spring advisories after compatible library fixes; see SECURITY.md. Docker daemon/Testcontainers/container runtime and remote CI remain unverified. See REPORT.md for complete results, decisions and changed-file inventory.

# Frontend Foundation & API Integration — engineering report

Date: 2026-12-09. At the initial implementation handoff, changes stayed uncommitted
in the existing working branch. Commit and push were subsequently authorized on
2026-12-10. No merge, remote rule changes, new dependencies or production data
mutations were performed.

## Executive result

Home, catalogue and offer details now consume validated Spring Boot data. Backend
failure never fabricates inventory. Prices, stock and deadlines come from the server;
local UI derives only formatting/discount/savings/availability. Existing branding,
fonts, images, responsive controls, favorites and return navigation are retained.
Authentication/reservations remain deliberately absent.

## Audit and architecture

Initial findings are in [AUDIT.md](AUDIT.md). Before: browser-relative fixture dates,
demo-cookie proxy, independent metadata fixture lookup and whole-array client
filtering. After: route orchestration → server-only direct service read → validated
DTO/domain → established UI; URL filters → abortable same-origin paginated API read.
A common application shell owns navigation/footer. [ARCHITECTURE.md](ARCHITECTURE.md)
and [DATA_FLOW.md](DATA_FLOW.md) describe concrete modules and boundaries; four ADRs
record the choices. Obsolete unauthenticated OfferDetails and approximate map were
removed only after verifying no active consumers.

## Implemented functionality

- SQL search/category/district/maxPrice/soon/ID filtering, stable ordering and page
  totals. Distinct district options come from the full active catalogue. Category facets exclude selected category and include other predicates.
- Effective active price through PricingService for both list/detail; static policy
  and money/locking/reservation price snapshots remain intact.
- Unknown-input DTO validation and domain mapping, safe local raster paths, integer
  KZT, ISO times, stock validation, structured Problem Details/status/correlation.
- GET/POST/PATCH/DELETE transport, timeouts/cancellation, bounded transient read
  retry; no write retries, arbitrary backend detail disclosure or invented auth.
- Proper missing-offer HTTP 404, readable sold-out/expired detail, safe error/retry,
  route loading/error states, metadata request memoization and no-store inventory.
- URL canonical catalogue state, browser navigation, abort/late-response protection,
  60-second visible-tab freshness, shared timer subscriptions and no per-card fetch.
- Local favorite key preserved, undo/cross-tab/storage fallback retained. Archive
  resolves IDs independently of active filters/page, including missing/expired rows.
- Known local generated-image provenance retained from asset metadata; no claim of
  verified restaurants or real-world availability. Seed remains clearly unverified.

Backend contract extensions and rationale are in [API_INTEGRATION.md](API_INTEGRATION.md)
and [backend API](../backend/API.md). No persistent schema changed; no Flyway migration
was appropriate. Development seed expands from 8 to the established 20 examples only
on an empty dev database; restart never replenishes or advances deadlines.

## Removed demo runtime

Removed proxy/cookie session injection, server fixture snapshots, automatic expired
batch renewal, refresh buttons and fabricated map points. Legacy prototype fixtures
and session arithmetic moved into tests/fixtures, with existing useful regression
tests retained. No app/component/feature runtime imports a test fixture. Prices and
stock no longer originate in frontend constants. Backend outage tests explicitly
check zero offer cards on home, list and details.

## Freshness and security

Details check existence before any parent loading boundary can flush HTTP 200; only
home/catalogue stream their loading placeholders. Shared navigation has its own
Suspense boundary. RSC/detail metadata deduplicate within one request, not between
visitors. Reads use no-store and dynamic routes, refresh at most once a minute per
visible route, and cancel obsolete filter requests. Browser never receives internal
BACKEND_URL or the test/admin credential. Existing bearer ownership/admin/CORS/CSRF,
body/rate admission, SQL escaping, transaction locks and price floors are unchanged.
No new lint/coverage/security exemptions were added; typed lint now includes new
feature/shared directories.

## Verification evidence

Executed locally with Node 24.12.0 / Java 17.0.19:

| Command                                         | Actual result                                                                                                                                 |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci --cache /tmp/damtap-npm-cache`          | Passed; 447 packages, audit 0 vulnerabilities                                                                                                 |
| `BACKEND_URL=http://127.0.0.1:18080 make check` | Passed repository, Java and frontend gates                                                                                                    |
| `npm run lint`                                  | Passed, zero warnings                                                                                                                         |
| `BACKEND_URL=… npm run typecheck`               | Passed                                                                                                                                        |
| `npm test`                                      | 36 passed, zero skipped                                                                                                                       |
| `BACKEND_URL=… npm run build`                   | Passed; data routes dynamic                                                                                                                   |
| `make backend` / Maven verify                   | 64 tests passed; Spotless/SpotBugs/PMD/CPD/ArchUnit/JaCoCo gates passed                                                                       |
| `make integration`                              | Passed against isolated PostgreSQL 17.10: 64 ordinary + 30 PostgreSQL tests                                                                   |
| `npm run test:integration`                      | Passed with actual Spring + Next + Chromium: 17 responsive test entries, 1 API/freshness/availability/pagination test, 1 stopped-backend test |
| `npm run test:responsive` (inside harness)      | Passed all 8 prescribed widths; zero browser runtime errors                                                                                   |
| `make repository`                               | YAML/actionlint/working-tree secret scan passed, no leaks                                                                                     |
| `git diff --check`                              | Passed                                                                                                                                        |

Initial sandbox-only Java execution failed because local sockets/JVM attach were
blocked. Re-execution with local process permissions passed. Default npm cache had
EACCES; a separate /tmp cache fixed it without changing lockfile. An initial C-locale
PostgreSQL test cluster did not case-fold Cyrillic; a newly initialized UTF-8 locale
cluster passed the unchanged search/security tests. No user database was used.

Responsive suite covers all eight prescribed widths and 16 browser scenarios (17
node test entries including parent), with screenshots in ignored output/playwright.
It checks overflow, keyboard/focus, touch targets, Russian/Kazakh text, reduced motion,
header/footer/navigation, sorting, search, district, favorites, sharing return links,
stock and missing pages. Browser console runtime errors are asserted absent. Actual
backend/browser tests also verify sold-out and expired details, real 22-item pagination
and history return, plus the minute refresh request. Actual backend tests cover
price/stock updates; browser HTTP mocks separately exercise
schema/freshness trust boundaries, without being claimed as full backend proof.

## Measurements and limitations

No Lighthouse, production latency/load, bundle-before/after or field performance
metrics were measured. Screenshots/layout metrics are browser evidence only. Local
font delivery/image blur previews remain; the approximate MapLibre runtime is gone.
SQL facets currently issue a bounded count query per broad category, independent of
page size; consolidate with grouped aggregates if catalogue load warrants it.

Fully implemented/verified: main backend data flow, SQL pagination/filter contract,
API decoding/errors, preserved visual shell/favorites, static pricing integration,
ordinary/PostgreSQL quality gates and responsive behavior.

Partially implemented: local favorite catalogue resolves the first 100 IDs and says
so; all other IDs persist, and archive supports independent groups of 100. Global
sorting across arbitrarily large favorites is deferred to account-scoped persistence.

Deferred with explicit UI: unsupported subcategories and verified-coordinate map;
server-wide suggestion search is not approximated by one loaded page. Existing asset
provenance is supported, but merchant-supplied provenance/venue verification needs a
future persistent contract. Arbitrary loaded photos do not become verified food.

The initial audit found no DynamicMarkdownPricingStrategy. Integrating main on
2026-12-10 resolves that earlier blocker: the existing strategy, price-history audit,
and reservation lifecycle are retained. Static remains the default. SQL price-based
filter/order semantics still use stored base prices and need separate alignment for
effective-price catalogue semantics under dynamic pricing. No pricing algorithm or
global policy was changed by merge resolution. Expired rows retain stored price.

Not verified remotely: GitHub Actions execution, deployed OIDC/provider behavior,
production security/load/accessibility certification. CI now includes reproducible
actual Spring/browser execution; PostgreSQL CI remains mandatory in the backend job.

## Next phase and local use

Proceed with Authentication & Identity: trusted OIDC session/token handling, explicit
customer session boundaries, then authenticated reservations using server snapshots.
Coordinate account favorite persistence and restaurant verification separately.
Do not introduce fake user accounts, token storage or successful checkout placeholders.

Startup/verification commands are in [README](../../README.md) and [TESTING.md](TESTING.md).
BACKEND_URL is required during production build/typegen/start; the example contains
no secrets. Use separate dev seed databases, Java 17 and Node 24. Do not run integration
checks on ordinary application data. For local PostgreSQL without Docker, follow the
existing disposable `damtap_refactor_test` guard in backend testing docs.

## File inventory

Current implementation changes (M modified, D removed, A new); fixture moves are
shown as removal/addition until Git stages rename detection. No generated artifacts
or local database files are included.

```text
 M .env.example
 M .github/workflows/ci.yml
 M PRODUCT.md
 M README.md
 M app/layout.tsx
 M app/offers/[id]/page.tsx
 D app/offers/loading.tsx
 M app/offers/page.tsx
 M app/page.tsx
 M backend/src/main/java/kz/damtap/backend/offer/OfferCatalogue.java
 M backend/src/main/java/kz/damtap/backend/offer/OfferController.java
 M backend/src/main/java/kz/damtap/backend/offer/OfferModels.java
 M backend/src/main/java/kz/damtap/backend/offer/OfferService.java
 M backend/src/main/resources/demo-offers.json
 M backend/src/test/java/kz/damtap/backend/ApiIntegrationTest.java
 M components/Catalogue.tsx
 M components/CatalogueCard.tsx
 M components/CatalogueCategories.tsx
 M components/CategoryRow.tsx
 M components/FavoritesArchive.tsx
 M components/FilterPanel.tsx
 M components/Header.tsx
 M components/HomeExperience.tsx
 M components/OfferCard.tsx
 D components/OfferDetails.tsx
 D components/OfferMap.tsx
 M components/OfferPage.tsx
 M components/OfferPhoto.tsx
 M components/OfferSearch.tsx
 M components/OfferStrip.tsx
 D components/RefreshDemoButton.tsx
 D components/useDemoRefresh.ts
 M components/useFavorites.ts
 M components/useOfferClock.ts
 M data/demo-locations.ts
 D data/offers.ts
 M docs/backend/API.md
 M docs/engineering/STATIC_ANALYSIS.md
 M eslint.config.mjs
 M lib/api.ts
 M lib/catalogue.ts
 D lib/demo-session.ts
 M lib/favorites.ts
 M lib/offer-clock.ts
 M lib/offer-search.ts
 M lib/pickup-status.ts
 M lib/search-params.ts
 D lib/server-offers.ts
 M next.config.ts
 M package.json
 D proxy.ts
 M tests/api.test.mjs
 M tests/catalogue.test.mjs
 M tests/responsive.browser.mjs
 A app/error.tsx
 A app/offers/[id]/error.tsx
 A backend/src/main/java/kz/damtap/backend/offer/CatalogueFilters.java
 A components/ApiUnavailable.tsx
 A components/ApplicationShell.tsx
 A components/OffersLoading.tsx
 A components/useDataRefresh.ts
 A docs/frontend/API_INTEGRATION.md
 A docs/frontend/ARCHITECTURE.md
 A docs/frontend/AUDIT.md
 A docs/frontend/DATA_FLOW.md
 A docs/frontend/REPORT.md
 A docs/frontend/TESTING.md
 A docs/frontend/adr/001-frontend-architecture.md
 A docs/frontend/adr/002-backend-as-source-of-truth.md
 A docs/frontend/adr/003-api-client-and-error-handling.md
 A docs/frontend/adr/004-data-freshness-and-caching.md
 A features/catalogue/api/query.ts
 A features/catalogue/api/useCatalogue.ts
 A features/catalogue/model/filters.ts
 A features/favorites/useFavorites.ts
 A features/offers/api/decoder.ts
 A features/offers/api/server.ts
 A features/offers/model/generated-images.json
 A features/offers/model/offer.ts
 A features/offers/model/price.ts
 A shared/api/client.ts
 A shared/api/config.ts
 A shared/api/server.ts
 A tests/fixtures/demo-session.ts
 A tests/fixtures/offers.ts
 A tests/integration.browser.mjs
 A tests/load-ts.mjs
 A tests/offer-api.test.mjs
 A tests/outage.browser.mjs
 A tests/run-browser.mjs
```

## Local preview recovery — 2026-12-10

The screenshot showed an unreachable Spring service: only Next.js was listening on
3000; the `/api` rewrite returned 500. Rebuilt the current backend jar and started
Java 17 on 8080 using a separate explicitly seeded in-memory development database.
Existing application databases and browser favorites were untouched. The Next API
returned 20 seeded offers after startup and the homepage rendered backend data.
After the overnight date change those original seed deadlines expired; the same
running backend now correctly returns zero active offers. No timestamps or inventory
were renewed to hide expiry.

`ApiUnavailable` now uses a dedicated grouped error layout: a readable page heading,
explanation and retry button stay together with token spacing. Retry has a pending
state. It no longer places three siblings into separate full-height loading-grid
rows. README explicitly explains that `npm run dev` starts Next only and the backend
terminal must remain running.

Validation: ESLint/typecheck, 36 unit tests and production build passed. Responsive
suite passed all 17 entries and actual Spring API/freshness suite passed. The first
full browser attempt hit its existing 240s parent timeout after a 210s delay in one
scenario; thresholds were not changed. The added error-layout check initially
matched Next's route announcer as a second alert; scoped it to main and reran the
outage suite successfully. The final outage check passed all three data routes,
with compact spacing/no overflow at 320 and 1440 px. Screenshots are in ignored
`output/playwright/outage-320.png` and `outage-1440.png`.

The user's Chrome tab could be listed but attachment was blocked by the desktop
browser network-policy requirement. No browser configuration was modified; the
visible user tab must be reloaded manually. Verification used HTTP checks and the
repository's isolated automated browser suites. Temporary test servers were stopped;
the local preview backend on 8080 was left running.

## Merge with main — 2026-12-10

Integrated main at f091adf into the frontend feature branch. OfferService was the
only textual conflict. The resolution retains the filtered CataloguePage envelope,
category counts and district options, while using main's single PricingService
injection and shared toView/effectivePrice mapping. Admin price changes, immutable
price audit, offer locking and the reservation lifecycle remain from main.
No pricing formula, default strategy, security check or quality threshold changed.

Extended the dynamic pricing regression to exercise district/category/budget/soon/ID
filters and the page's totals/facets together with the effective-price response.
The stored-base-price SQL filtering/order limitation under dynamic pricing remains
explicit in API_INTEGRATION.md; static stays the default.

Verification: full make check passed (80 ordinary backend tests, 36 frontend tests,
format/static/security/architecture/coverage checks and production build). Real
PostgreSQL make integration passed 31 integration tests on a fresh disposable cluster,
also rerunning the 80 ordinary backend tests. No conflict markers or unresolved
index entries remain. Frontend UI files were unchanged by the merge.

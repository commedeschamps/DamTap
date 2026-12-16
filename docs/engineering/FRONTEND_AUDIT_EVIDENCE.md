# Frontend audit evidence — 2026-12-11

Scope: current tracked frontend, its API boundary, design context, tests and CI. No application functionality, dependencies, credentials, framework versions or thresholds were changed. This is supporting evidence for SKILLS_AUDIT.md and ENGINEERING_ROADMAP.md.

## Method and versions

Applied the installed Vercel React performance guidance and Impeccable technical audit playbook. Impeccable context successfully read PRODUCT.md, DESIGN.md and app/page.tsx; the read-only detector returned `[]` for `app components features`. That means no detector matches, not proof of WCAG compliance. No design refinement was performed. Existing brand, raster assets and Manrope remain intact.

Resolved package-lock.json versions: Next.js 16.4.6, React/React DOM 19.3.0, TypeScript 5.9.3, Tailwind CSS 4.3.3, Playwright 1.65.2. Commands used Node 24.12.0. Guidance must target the installed Next version; neither this audit nor skill installation requires an upgrade.

The in-app Browser runtime was initialized according to its skill, but `agent.browsers.get('iab')` reported unavailable and browser discovery returned `[]`. Following troubleshooting, no user browser was controlled. The existing repository Playwright harness supplied actual rendered Chromium evidence instead. Initial sandbox execution failed on Java socket binding (`Operation not permitted`); the unchanged harness succeeded with local process permissions. This was an environment limitation, not an app defect.

## Measured baseline

| Check                                                                                          | Actual result in this audit                                                                  |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `npm run lint`                                                                                 | Exit 0, zero warnings                                                                        |
| `npm run typecheck` without BACKEND_URL                                                        | Exit 1: `BACKEND_URL is required in production`                                              |
| `BACKEND_URL=http://127.0.0.1:18080 npm run typecheck`                                         | Exit 0                                                                                       |
| `npm test`                                                                                     | 36 passed, 0 failed/skipped                                                                  |
| `BACKEND_URL=http://127.0.0.1:18080 npm run build`                                             | Exit 0, webpack production build; `/`, `/offers`, `/offers/[id]` dynamic                     |
| `npm run test:integration` with local process permissions                                      | Exit 0: 17 responsive entries, 1 actual Spring API/freshness test, 1 stopped-backend test    |
| `npm audit --audit-level=info --json --cache /tmp/damtap-audit-npm-cache` with registry access | Exit 0, 0 known vulnerabilities reported (532 dependency entries)                            |
| Impeccable `detect --json app components features`                                             | Exit 0, `[]`                                                                                 |
| Frontend coverage                                                                              | Not measured; existing npm test script does not emit a coverage percentage                   |
| Lighthouse / INP / LCP / field performance                                                     | Not measured                                                                                 |
| Accessibility conformance                                                                      | Partial implementation/browser checks only; no WCAG certification or full automated axe scan |

Production output measured immediately after the successful build: 37 JavaScript files under `.next/static`, 1,511,213 bytes raw and 489,700 bytes summed gzip. This is **all emitted JavaScript**, including shared/route chunks, not one route's transfer size or Next First Load JS. Reproduce with a recursive `.next/static` file walk, filter `.js`, sum file byte lengths and `gzipSync(file).length` using Node zlib. Largest raw chunks: 250,385; 241,744; 218,916; 203,721; 146,270 bytes. No before/after reduction is claimed.

Temporary command logs: `/tmp/damtap-frontend-{lint,typecheck,typecheck-configured,tests,build,browser}.log`, `/tmp/damtap-frontend-npm-audit.json`, `/tmp/damtap-impeccable-audit.json`. These are local session evidence, not committed artifacts or durable CI records.

## Verified defects / inconsistencies

### FE-01 — P2: search copy promises behavior the production search does not provide

Evidence: `components/OfferSearch.tsx:78` says “Можно с опечатками или латиницей”; `components/Catalogue.tsx:41` intentionally passes an empty suggestions array; `features/catalogue/api/query.ts:5` forwards the literal query; `backend/src/main/java/kz/damtap/backend/offer/OfferCatalogue.java:78` and `:110` implement escaped, case-insensitive literal substring matching. Its default order is `createdAt` (`OfferCatalogue.java:39`), while `lib/catalogue.ts:16` says search shows closest matches first. The legacy Fuse implementation in `lib/offer-search.ts:40` exists, but does not make backend results fuzzy or relevance ranked.

Impact: users following the hint can get zero results for a typo/transliterated term and see a false explanation of ordering. These are verified code-level contract discrepancies; a particular fuzzy query was not independently exercised in the browser during this audit.

Proposed solution: change the hints/descriptions to the actual literal substring and default ordering contract, or design a separately tested server search feature. Components: OfferSearch, catalogue labels, catalogue backend if behavior is expanded. Complexity: S for copy; M/L for search. Skills: Impeccable clarify, API design principles, API contract testing. Acceptance: every search claim has a real API-backed regression; typo/Latin promises disappear until supported. Verify literal/typo/transliterated queries against actual Spring data and visible copy.

### FE-02 — P2: request page normalization and displayed page can disagree

Evidence: `lib/search-params.ts:5` accepts any parsed integer; `features/catalogue/api/query.ts:6` clamps only the API page into 0..100000; `components/Catalogue.tsx:111` displays and increments/decrements the original `filters.page`. Thus `/offers?page=-10` requests server page 0 while the label derives “Страница -9”. Huge positive values similarly disagree with the requested page. Source tracing verifies this mismatch; it is not reported as a browser-reproduced defect.

Proposed solution: normalize once at the route/URL state boundary, reflect canonical page state consistently, and handle page numbers beyond available results with an explicit first-page recovery. Components: URL parsers, catalogue query and pagination. Complexity: S. Skills: Vercel React, e2e testing, systematic debugging. Acceptance: negative/huge/malformed/back-forward page cases never display a negative or contradictory page; rendered label equals requested page + 1. Verify query tests plus browser URL cases.

### FE-03 — P3: Impeccable design sidecar is stale

The installed engine's context output flags `design-sidecar-stale`: DESIGN.md is newer than `.impeccable/design.json`. The report also contains historical DESIGN prose about mock data, while PRODUCT.md/current routes describe API-backed data. This creates conflicting agent context, not an observed user-facing defect. Refresh the sidecar with Impeccable document in a separate authorized documentation maintenance pass and reconcile historical/current sections. No drift repair was made as a side effect of this audit.

## Product gaps and improvements (not regressions)

| Priority / ID | Evidence and problem                                                                                                                                                                                                                        | Proposed next task / acceptance / verification                                                                                                                                                                                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1 / FE-04    | `components/OfferPage.tsx:47` explicitly states reservations unavailable; `components/HomeExperience.tsx:41` says merchant applications are not accepted. No frontend customer session or checkout is wired.                                | Plan trusted OIDC identity/session first, then authenticated reservation against server snapshots and ownership. M/L. Spring Security, STRIDE, API contracts, e2e skills. Acceptance: real sign-in/out, owned reservations, expired/sold-out/401/403/409 flows; validate actual provider and integration tests. No invented tokens/localStorage auth. |
| P2 / FE-05    | `components/Catalogue.tsx:35` resolves the first 100 local favorites; `:107` discloses the limit. `Catalogue.tsx:109` explicitly defers map due to missing verified coordinates; `app/offers/page.tsx:14` defers unsupported subcategories. | Separate product tasks for account favorites and merchant/location/category data contracts. M/L. API design, data modeling, responsive design. Acceptance: documented cross-device ownership and pagination semantics; verified coordinates before map display; contract and real browser tests. Current honest disclosure is correct behavior.       |
| P2 / FE-06    | `package.json:11` runs node tests without coverage; current test/browser evidence does not include axe or a complete screen-reader/contrast review.                                                                                         | Establish meaningful frontend coverage and an a11y baseline with critical-flow keyboard/screen-reader/contrast checks. M. WCAG audit + e2e skills. Acceptance: reproducible report per route/state and explicit findings/false positives; test limits must not conceal business logic.                                                                |
| P2 / FE-07    | Emitted JS baseline above; `components/Providers.tsx:13` includes motion/tooltips/toasts globally, `components/HomeExperience.tsx:11`/`:12` import static marketing sections into a client tree.                                            | Profile per-route chunks/network and interaction costs before splitting client boundaries. M. Vercel React bundle/server serialization guidance. Acceptance: recorded route-level baseline, no regression in branding/focus/interaction, measured savings if changed. This is a profiling proposal, not evidence of slow field performance.           |
| P3 / FE-08    | `package.json:29` retains maplibre-gl while its only source occurrence is a type import in `lib/map-loading.ts:1`; the rendered map is deferred.                                                                                            | Review obsolete map helper/dependency in a narrow cleanup task. S. Supply-chain review. Acceptance: prove no runtime consumers and keep lockfile/tests reproducible. No claim that the unused dependency currently enters a client bundle.                                                                                                            |

Dynamic pricing API filter/order mismatch is backend-owned and should be incorporated from the backend audit; frontend shows effective response prices and cannot repair SQL semantics by sorting one loaded page.

## Architecture and positive evidence

- Routes orchestrate server reads; `features/offers/api/server.ts:5` memoizes detail reads using React cache (including metadata), while catalogue uses server-only transport. `shared/api/client.ts:39` uses `cache: no-store`, bounds timeouts, validates unknown payloads through a required decoder, retries GET only once and never retries writes. No fixture fallback enters user inventory.
- `features/offers/api/decoder.ts:17` validates integer KZT, ISO timestamps, stock, allowed categories and local raster paths before domain mapping. `lib/catalogue.ts:66` restricts detail return links to the local catalogue.
- `features/catalogue/api/useCatalogue.ts:9` aborts obsolete requests, guards late responses, refreshes once per visible minute and handles visibility changes. Local URL state uses nuqs; browser favorites use `useSyncExternalStore`, storage events and undo (`features/favorites/useFavorites.ts:14`). No evidence justifies adding Redux or another global state dependency.
- `app/layout.tsx:17` declares Russian; Header includes a skip link (`components/Header.tsx:23`) and active navigation states; forms/controls use labels and Radix/Vaul primitives. `app/globals.css:117` defines focus-visible outlines and `:125` defines 44px common buttons. MotionConfig respects reduced motion (`components/Providers.tsx:13`); cards derive availability from actual deadlines rather than renewing inventory (`lib/offer-clock.ts:5`).
- Palette, typography and rounding are tokenized in app/globals.css; provided raster assets/Manrope remain. The detector found no matches. This does not replace manual contrast or semantic testing.
- CI pins actions to SHA, limits token permissions, uses npm ci, runs typed lint, tests, build, npm audit, and has a dedicated actual Spring + Chromium integration job (`.github/workflows/ci.yml:84`). Existing browser suite is substantive rather than screenshots alone.

## Browser and UI evidence

The unchanged `tests/run-browser.mjs:40` harness started Spring against `jdbc:h2:mem:damtap-browser-test` with dev-only seed and random test admin credential, Next on 3100, then stopped its servers. This is browser/API smoke evidence, **not PostgreSQL concurrency/migration proof**; no user database was touched.

All eight widths passed: 320, 360, 375, 390, 430, 768, 1024 and 1440 pixels. Checks include no document overflow, three main routes, footer visibility above fixed bottom navigation, favorite targets >=44px, long Russian/Kazakh text, keyboard focus, reduced motion, carousel/navigation, filtering/sorting/favorites and missing routes. The responsive parent plus subtests reported 17 pass entries and zero runtime errors. The actual Spring test verified API/detail, schema-error handling, minute freshness, availability and pagination; stopped-backend test verified honest error states on each data route. Screenshots and metrics are regenerated in ignored `output/playwright/`; `after-home-390-viewport.png` was visually inspected and showed legible search, hero, category cards and bottom navigation without visible clipping.

These are emulated Chromium viewports/keyboard interactions. Physical-device touch dragging, Safari/Firefox, screen readers, 200% text resize and complete contrast remain unverified. No WCAG AA conformance score is asserted from partial evidence. No P0 frontend defect was established in this audit.

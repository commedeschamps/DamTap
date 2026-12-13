# Verification

Use Node 24 and Java 17. Commands:

```sh
npm ci
export BACKEND_URL=http://127.0.0.1:18080
make check
npm run test:integration
# With independently started frontend + controlled backend:
DAMTAP_TEST_URL=http://127.0.0.1:3100 npm run test:responsive
make integration # Docker, or explicit disposable PostgreSQL vars per backend docs
```

`test:integration` requires a production frontend build pointing to 18080 and the
packaged backend jar. It refuses occupied test ports, starts actual Spring Boot on
18080 with an isolated in-memory H2 database and explicit dev seed, starts Next on
3100, runs `npm run test:responsive` and API browser checks, then stops Spring and checks
honest outage rendering. All owned processes are stopped at exit. It never opens a
user database. Browser install: `npx playwright install --with-deps chromium` (Linux)
or use installed Chromium/Chrome via DAMTAP_BROWSER_CHANNEL.

Pure tests retain prototype fixtures under tests/fixtures to verify search, local
favorites, time boundaries, scroll restoration and images/fonts. New API tests cover
mapping/schema, integer prices, availability, query serialization, status/problem/
correlation retention, invalid JSON, bounded read retry, write non-retry, cancellation
and timeout. HTTP mocks prove boundary behavior only. Spring ApiIntegrationTest and
its inherited PostgreSQL suite prove SQL filters/facets, page totals, ID archive,
price/stock updates and legacy/security contracts against real application services.

Responsive viewports: 320/360/375/390/430/768/1024/1280/1440/1920. Screenshots and measurements
are written to ignored output/playwright; no Lighthouse scores are inferred. See
REPORT.md for exact executed results and remaining limits.

The test runner generates an ephemeral admin key only for its isolated backend and
passes it to the Node integration test, never browser code. That test creates
controlled sold-out/expiring offers and two active rows to exercise real pagination.
Artificial browser clocks test minute refresh; pagination/history run in a separate
page with real clocks so motion timers are not frozen by the freshness test.

Catalogue regression coverage includes explicit price application, invalid range,
slider/input synchronization, compact district select, chips, URL back/forward, no requests
during editing or dragging, centered 1280px shell, 256px sidebar, 24px gap and three desktop columns. Mobile checks cover
staged edits, Tab containment, Escape/focus restoration, scroll lock, safe-area footer
and zero-result recovery. Screenshots include desktop price sidebar and mobile sheet.

`tests/catalogue-geo.browser.mjs` runs after the existing catalogue contract tests.
It creates clearly isolated GEO TEST rows through the actual protected admin API in
the disposable browser DB. Synthetic coordinates exist only in that test and its
Chromium context, never the runtime seed. The browser grants a real test geolocation
permission, checks explicit activation, 1/3/5 km SQL results, distance ordering and
unknown-coordinate exclusion, then denies permission via Chromium CDP. It verifies
that no coordinates are serialized in URLs/storage and reload does not auto-prompt.

PostgreSQL verification can use the documented disposable external test DB contract
when Docker is unavailable. In this refactor the full `make integration` ran against
a temporary local PostgreSQL 17 cluster (UTF-8 locale), port 18543, DB
`damtap_refactor_test`. The cluster was stopped and removed afterward. V1→V5 migration
checks preserve existing prices/history and leave unknown venue coordinates null.

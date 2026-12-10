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

Responsive viewports: 320/360/375/390/430/768/1024/1440. Screenshots and measurements
are written to ignored output/playwright; no Lighthouse scores are inferred. See
REPORT.md for exact executed results and remaining limits.

The test runner generates an ephemeral admin key only for its isolated backend and
passes it to the Node integration test, never browser code. That test creates
controlled sold-out/expiring offers and two active rows to exercise real pagination.
Artificial browser clocks test minute refresh; pagination/history run in a separate
page with real clocks so motion timers are not frozen by the freshness test.

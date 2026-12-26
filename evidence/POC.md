# Proof of Concept — PostgreSQL 17 Concurrency and Idempotency

This document records the verified proof-of-concept runs backing the PA2 report (`DamTap_PA2_Report.docx`).

## Verified baseline run

- **Baseline commit:** `0c76286` (PR #17, full tree `0c762861b04f8dbfa64325e0c58d0f9961442ceb`)
- **CI run:** [GitHub Actions backend `verify` (run `51899799107`)](https://github.com/commedeschamps/DamTap/actions/runs/51899799107)
- **Database:** `postgres:17-alpine` (PostgreSQL `17.12`) via Testcontainers
- **Flyway schema:** `V1` through `V11` applied cleanly on an empty schema and upgraded from `V1` to `V11`
- **Verbatim filtered log:** [poc-failsafe.txt](poc-failsafe.txt)

## Summary of results

| Test suite                      | Tests run | Failures / Errors / Skipped |
| ------------------------------- | --------- | --------------------------- |
| Unit & H2 suite (`surefire`)    | 122       | 0 / 0 / 0                   |
| `PostgresMarketplaceIT`         | 15        | 0 / 0 / 0                   |
| `PostgresIntegrationIT`         | 34        | 0 / 0 / 0                   |
| `PostgresSecurityIT`            | 9         | 0 / 0 / 0                   |
| **Total Failsafe (`postgres`)** | **58**    | **0 / 0 / 0**               |

Subsequent security fixes on `main` (PR #18 `ad500fc`, PR #19 `53497ac`) also passed all four GitHub Actions jobs (`verify`, `Lint and production build`, `Repository security and workflow checks`, and `Spring Boot and browser integration`).

## Reproduction commands

```sh
# With Docker running (Testcontainers PostgreSQL 17):
cd backend && ./mvnw -B -ntp -Ppostgres-it clean verify

# Or via the repository Makefile:
make integration
```

To run against an explicit disposable PostgreSQL 17 database named `damtap_refactor_test`, provide `TEST_DB_URL`, `TEST_DB_USER`, and `TEST_DB_PASSWORD`.

## Editable diagram sources

Editable monochrome academic SVG sources matching the PA2 report are stored under [docs/pa2/diagrams/](../docs/pa2/diagrams/).

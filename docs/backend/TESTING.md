# Testing

```sh
cd backend
./mvnw verify
./mvnw -Ppostgres-it verify
```

Normal verify runs JUnit/AssertJ/MockMvc/real HTTP security tests against disposable H2, unit pricing/configuration tests, ArchUnit and Spotless. It never accesses the default file database. A temporary legacy H2 file fixture also verifies that Hibernate dev upgrade preserves stock/price and leaves unknown initial values null. Existing tests were preserved and adapted only for moved packages, private field access and valid JDBC fixture setup.

The explicit postgres-it profile adds Failsafe `*IT` tests. With no TEST_DB_URL it starts PostgreSQL 17 using Testcontainers; missing Docker fails this requested profile rather than silently skipping or switching to H2. Without the profile PostgreSQL tests are intentionally not selected. Alternatively provide TEST_DB_URL, TEST_DB_USER and TEST_DB_PASSWORD for a **disposable** database named `damtap_refactor_test`. Tests delete marketplace rows. Never point them at valuable data. Use environment secret injection; do not put passwords in shared commands.

```sh
# After exporting credentials for an isolated PostgreSQL test database:
./mvnw -Ppostgres-it verify
```

The PostgreSQL API/security suites inherit the same behavioral tests as H2 but override their Spring configuration to use real PostgreSQL, Flyway and Hibernate validation. Additional tests cover constraints/foreign keys, transaction rollback, rerunning migrations without data loss, and a populated V1→V2 upgrade in an isolated temporary schema. Both last-portion and same-customer quota races run on PostgreSQL; an additional 12-customer race verifies exactly three reservations for three portions. Executor tasks have bounded waits and shut down in finally blocks.

Coverage includes unknown JSON fields/client prices, validation, sold-out/expired offers, immutable confirmed prices, owner-only access, verified-email matching/idempotent applications, invalid JWT signatures/issuer/audience/expiry/subjects, 16 KiB Content-Length/chunked bodies, admin auth before parsing, forwarding-header-resistant rate quotas, literal wildcard search, SQL paging, CORS, monitoring exposure, correlation IDs, OpenAPI security and transaction-outcome counters. Architecture checks enforce real module boundaries and reviewed-advisory prerequisites.

SQL measurement: loading 12 offers and all their allergens performs exactly **2 prepared statements**, asserted on H2 and PostgreSQL. Batch collection fetching avoids one allergen query per offer without unsafe pagination over collection fetch joins. This is query-count evidence, not a throughput or latency benchmark. No production load/performance test has been run.

Runtime advisory scan (Python standard library; network required):

```sh
./mvnw dependency:list -DincludeScope=runtime -DoutputFile=target/dependencies.txt
python3 scripts/audit-dependencies.py
```

The scanner sends public Maven coordinates/versions to OSV, reports findings and exact time-limited reviewed exceptions, and fails on unreviewed/expired advisories or an incomplete response/network error. Review [SECURITY.md](SECURITY.md) and the generated target/dependency-audit.json. Build-plugin/test/container vulnerabilities are outside this particular runtime scan.

Actual final counts, commands, environment and limitations are recorded in [REPORT.md](REPORT.md). Surefire/Failsafe XML and text reports are under backend/target; CI uploads them. Docker image build, container runtime and remote GitHub Actions were not verified locally because no Docker daemon was running. PostgreSQL semantics were verified independently using Homebrew PostgreSQL 17.10 in an isolated temporary cluster with random credentials.


The 2026-12-07 quality-infrastructure extension adds blocking static analysis, 19 architecture rules, negative gate fixtures and separate ordinary/PostgreSQL JaCoCo reports with baseline-derived thresholds. Historical foundation counts above are retained in its dated report. Current commands/results and suppression policy are documented in [engineering quality](../engineering/CODE_QUALITY.md) and [engineering report](../engineering/REPORT.md).

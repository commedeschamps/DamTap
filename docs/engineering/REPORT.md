# Code quality infrastructure — verified engineering report

Date: 2026-12-07, Asia/Almaty. Branch: `chore/code-quality-infrastructure`, based on the complete backend foundation `0591654`. No reset, force-push, merge, remote Ruleset change or push was performed.

## Assessment and implementation

Existing Spotless/google-java-format, ArchUnit, ordinary/PostgreSQL tests, OSV reviewed-advisory policy, Next ESLint/TypeScript and separate frontend/backend workflows were retained. Initial backend verify passed 46 ordinary tests. Frontend ESLint and 24 tests passed. Typecheck/build failed because node_modules contained incomplete duplicate `@types/* 2` folders; npm ci restored the lockfile installation and resolved that environment defect without hiding types. Java 17.0.19, Maven Wrapper 3.9.9 and Node 24.12.0 were used. The relevant React skill guided lint fixes; no additional skills, redesign or pricing algorithm were installed/implemented.

Pinned additions: SpotBugs Maven 4.10.5.0, Find Security Bugs 1.14.0, Maven PMD 3.28.0 with PMD 7.17.0/CPD, Enforcer 3.7.0, JaCoCo 0.8.16, TypeScript ESLint 8.74.0, actionlint 1.7.12, Gitleaks 8.30.1, yamllint 1.37.1 with hashed transitive packages. Existing formatter versions remain. Compatible releases were checked using official Maven/release metadata and executed on the supported toolchain. Third-party GitHub Actions now use exact resolved commit SHAs. No Spring BOM override or dependency exclusion was added to satisfy convergence. Maven Site Plugin's previously implicit version is explicitly managed. No redundant Checkstyle/second formatter was introduced.

Backend verify blocks formatting/import/line-ending issues, wrong Java/Maven, convergence/snapshot/plugin-version issues, unsuppressed SpotBugs/FindSecBugs, curated PMD/CPD, architecture/test failures and measured line/branch coverage regression. PMD's sole non-blocking review finding is intentional object creation while seeding separate offers; zero blocking violations/duplicates remain. Nineteen architecture rules plus negative fixtures enforce actual documented boundaries, constructor-only confirmed price writes, non-floating pricing and injected clocks without imposing theoretical layering.

ESLint now uses projectService for TypeScript application sources, recommended type-aware/Next/React/Hooks/a11y rules, unsafe-assertion checks and zero tolerated warnings. TypeScript strict mode is retained with casing/fallthrough checks; typecheck generates Next routes first. Twelve newly surfaced diagnostics were fixed without lint suppressions: async handler intent, typed map data instead of a JSON.parse cast, Promise-based rewrites, select/category/DOM narrowing, safe scroll-storage parsing and decoded API responses. Four added API tests reject malformed/inconsistent/negative/fractional receipts and preserve server/transport errors; no booking UI was enabled.

Root .editorconfig/.gitattributes/.gitignore, Make targets, checksum-pinned local CLI bootstrap and hash-pinned YAML packages provide one reproducible workflow. Local formatting may modify source; CI commands do not. No mandatory pre-commit hook was imposed.

## Findings and justified exceptions

The first SpotBugs/FindSecBugs run produced 26 messages: 1 high, 10 medium, 15 low. Four mutable-record findings were genuine defensive-copy omissions in request/response allergen lists; canonical constructors now protect aliases while leaving invalid null inputs to Bean Validation. Two Spring constructor warnings were resolved by final non-proxied guard configurations; resource lookup now uses DemoData.class. An additional anonymous-stream-class advisory introduced while refactoring was corrected with a static nested implementation.

The remaining 19 original messages are exact framework/informational cases represented by 12 class/method/pattern selectors. These include required JPA constructor validation/managed relationships, search/email case handling, an untrusted header immediately checked as an admin credential, named stateless-CSRF configuration and endpoint inventory. Cookie-only auth/unmapped roles are regression-tested. [STATIC_ANALYSIS.md](STATIC_ANALYSIS.md) records every selector, evidence, review responsibility and 2027-01-15 review date. There is no blanket source ignore or broad @SuppressWarnings. No frontend, Gitleaks or npm exception was needed.

Dependency policy remains unchanged: three exact Spring Framework 6.2.19 advisories are still unpatched and reviewed only for the current absent rendering prerequisites, with enforced expiry **2027-01-15**. The runtime OSV scan reports them rather than claiming zero vulnerabilities. Upgrade/supported patch work remains necessary. npm audit blocks all reported severities; the measured project lockfile has zero vulnerabilities. Scanner errors/timeouts are failures, never evidence of a clean result; one transient npm endpoint timeout was followed by a successful complete scan.

## Measured coverage

Baseline was measured on a separate original-commit copy before choosing thresholds, without explicit coverage exclusions. Ordinary coverage excludes no production business/DTO code; JaCoCo's normal compiler-generated-code filters still apply.

| Scope               | Original lines / branches | Final ordinary lines / branches | Minimum lines / branches |
| ------------------- | ------------------------- | ------------------------------- | ------------------------ |
| All production code | 88.20% / 69.62%           | 88.56% / 71.97%                 | 85% / 65%                |
| Pricing             | 92.59% / 71.88%           | 92.59% / 71.88%                 | 90% / 70%                |
| Reservations        | 97.22% / 66.67%           | 97.22% / 66.67%                 | 95% / 65%                |
| Security            | 89.86% / 83.75%           | 90.14% / 83.75%                 | 85% / 80%                |
| Offers              | 88.24% / 66.67%           | 89.12% / 77.36%                 | 85% / 65%                |

Unit and PostgreSQL suites use fresh separate execution files/reports. PostgreSQL-only coverage: **82.42% lines / 52.30% branches**; this does not inflate the ordinary gate. [coverage-baseline.json](coverage-baseline.json) and [verification.json](verification.json) retain actual counters. HTML/XML reports are generated under backend/target/site/jacoco and jacoco-it. No arbitrary exclusions or meaningless getter tests were used to reach thresholds.

An explicit package-negative control caught incorrect slash-separated JaCoCo include patterns during implementation; the configuration now uses dotted package names. Global and package thresholds were then verified against a passing positive basis and forced failures. A local class-loading error and later mismatched class/coverage IDs were observed in shared output without establishing an external cause. Final clean builds passed both in the workspace and in a separate temporary backend copy. Probe coverage now compiles/runs its own positive basis outside the active workspace rather than trusting mutable root target artifacts. No assertion was weakened to conceal these issues.

## Executed checks and results

| Check                                            | Actual result                                                                                   |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Final ordinary Java suite                        | **63 passed**, zero failures/errors/skips (includes 19 architecture rules and regression tests) |
| Final real PostgreSQL suite                      | **29 passed**, zero failures/errors/skips                                                       |
| Frontend tests                                   | **28 passed**, zero failures/skips                                                              |
| Spotless / Enforcer / SpotBugs + FindSecBugs     | passed; zero unsuppressed bugs/errors                                                           |
| Curated PMD / CPD                                | zero blocking violations / zero duplicate blocks >=150 tokens                                   |
| PMD review                                       | one intentional DemoData allocation finding; separately reported                                |
| Global and critical-package coverage             | passed; both positive and forced-failure controls verified                                      |
| Typed ESLint / strict TypeScript                 | passed, zero unresolved warnings/errors                                                         |
| Next.js production build                         | passed                                                                                          |
| YAML / actionlint / git diff --check             | passed                                                                                          |
| Gitleaks current files/history                   | no leaks; initial history had 39 commits, later scans include phase commits                     |
| OSV                                              | 98 runtime packages; three existing reviewed advisories, zero unreviewed/expired findings       |
| npm audit (all severities)                       | zero vulnerabilities                                                                            |
| make check / make security                       | passed                                                                                          |
| Docker runtime/image build/Testcontainers launch | not executed locally: daemon unavailable                                                        |
| Remote Actions / main protection                 | not executed or modified                                                                        |

PostgreSQL was Homebrew 17.10 in a fresh isolated temporary cluster with random credentials. It exercised actual locks, concurrent final portions/customer quota, twelve customers competing for three portions, owner checks, snapshot prices, constraints, rollback and Flyway upgrades. No user database was opened/migrated. The test server is stopped after verification; generated credentials are removed. Signed test tokens exercised security; no real OIDC deployment or production penetration/load test is claimed.

Ordinary reports remain under backend/target/surefire-reports. Verified PostgreSQL Failsafe/coverage reports from the isolated full run were retained alongside them after the final ordinary clean build. Machine-readable SpotBugs XML/SARIF, PMD/CPD/review, JaCoCo XML/HTML and public-advisory JSON exist in ignored build outputs. The relevant CI jobs upload explicit paths even on failure; no real secret values/cache trees are uploaded.

## Controlled failure evidence

18 controls were executed in disposable fixtures; [verification.json](verification.json) contains their actual exit codes/evidence. They cover Spotless, Java compilation, null dereference, weak MD5, empty catch, duplication, Maven version, global coverage, pricing-package coverage, ArchUnit violations, floating Promise, warning-only JSX, TypeScript mismatch, YAML duplicate key, invalid workflow context, synthetic secret, known affected OSV coordinate and npm affected lockfile. Each expected tool failure required nonzero status and detector-specific evidence. Architecture regression tests instead pass only when evaluating the real rules reports the expected violations.

The synthetic token was not a credential; its redacted report was checked for absence of the token format. The npm negative control created only a package lock, without installing/executing vulnerable dependency code. Coverage first requires a passing clean ordinary suite/normal thresholds in its own copy, so a stale-data error cannot masquerade as the controlled failure. Fixtures are removed; redacted logs/reports remain under .cache/quality/probes. Root source is not edited by the probe runner.

## CI, policy and limitations

Existing workflows were extended rather than adding competing pipelines. Stable existing frontend/backend job contexts remain; a repository security/workflow job was added. PR/main/development pushes, manual runs and weekly scans are covered; concurrency cancels stale runs. All actions use resolved SHAs, permissions are contents:read, checkout credentials are not persisted, Maven/npm caching is retained, and mandatory failures are not continued/ignored. No required workflow uses path filters that would leave a protected PR pending indefinitely.

A repository administrator must still configure the main Ruleset/status requirements described in [QUALITY_GATES.md](QUALITY_GATES.md). No remote settings were touched, and CI files alone do not prove merge protection. Docker/Testcontainers and remote Actions success remain unverified locally; real PostgreSQL was verified independently. Runtime OSV does not scan every build/test/container dependency, and signature/advisory scanners are not a security certification. Current Spring dependency debt and static-exception review obligations remain explicit.

## Developer commands and follow-up

```sh
make check
make integration          # Docker or disposable TEST_DB_* environment
make security
make format               # local source mutation only
python3 scripts/verify-quality-gates.py --network
```

Use Java 17, Node 24, Python 3.9+; on restricted machines pass MAVEN_ARGS=-Dmaven.repo.local=/writable/cache or the probe --maven-repo option. Direct backend `./mvnw verify` and frontend `npm run lint`, `npm run lint:fix`, `npm run typecheck`, `npm test`, `npm run build` are supported. [CODE_QUALITY.md](CODE_QUALITY.md) includes IDE/troubleshooting/coverage details; [SECURITY_SCANNING.md](SECURITY_SCANNING.md) documents scanners and exception handling.

Recommended next steps: run workflows remotely, enable main protection through an administrator, resolve the three Spring advisories before expiry, review narrow static exceptions when their prerequisites change, and tighten measured coverage/complexity only when meaningful tests/review justify it. Keep dynamic pricing and unrelated UI/product work outside this change.

## Changed files and commits

Phase commits:

```text
ea4d3aa chore(backend): enforce static analysis architecture and coverage gates
4b0eed7 fix(frontend): validate typed boundaries and enforce strict lint checks
200114a chore(quality): validate CI gates and add pinned repository security checks
```

The final documentation commit adds this report and the quality policy/evidence. Its own hash is available through git log after committing. AGENTS.md was already local-only via .git/info/exclude; it was updated in place as requested, without changing that existing exclusion or force-adding local instructions. Shared quality requirements are committed in README and docs/engineering.

Use `git diff --name-status 0591654..chore/code-quality-infrastructure` and `git log --reverse --oneline 0591654..chore/code-quality-infrastructure` for exact history. Changed-file inventory (plus local-only AGENTS.md above):

```text
.editorconfig
.gitattributes
.github/workflows/backend.yml
.github/workflows/ci.yml
.gitignore
.gitleaks.toml
.nvmrc
.yamllint.yml
Makefile
README.md
backend/README.md
backend/config/pmd-review.xml
backend/config/pmd-ruleset.xml
backend/config/spotbugs-exclude.xml
backend/pom.xml
backend/src/main/java/kz/damtap/backend/config/DevelopmentConfiguration.java
backend/src/main/java/kz/damtap/backend/config/ProductionConfiguration.java
backend/src/main/java/kz/damtap/backend/offer/DemoData.java
backend/src/main/java/kz/damtap/backend/offer/OfferModels.java
backend/src/main/java/kz/damtap/backend/security/ApiRequestGuard.java
backend/src/main/java/kz/damtap/backend/security/CustomerSecurity.java
backend/src/test/java/kz/damtap/backend/ArchitectureGateRegressionTest.java
backend/src/test/java/kz/damtap/backend/ArchitectureTest.java
backend/src/test/java/kz/damtap/backend/EngineeringArchitectureRules.java
backend/src/test/java/kz/damtap/backend/SecurityRegressionTest.java
backend/src/test/java/kz/damtap/backend/offer/OfferModelsTest.java
backend/src/test/java/kz/damtap/backend/pricing/PricingServiceTest.java
backend/src/test/java/qualityfixtures/PersistenceController.java
backend/src/test/java/qualityfixtures/pricing/BrokenPricing.java
components/Catalogue.tsx
components/HomeExperience.tsx
components/OfferDetails.tsx
components/OfferMap.tsx
components/OfferPage.tsx
components/OfferSearch.tsx
components/OfferStrip.tsx
components/SelectControl.tsx
docs/backend/TESTING.md
docs/engineering/AUDIT.md
docs/engineering/CODE_QUALITY.md
docs/engineering/QUALITY_GATES.md
docs/engineering/REPORT.md
docs/engineering/SECURITY_SCANNING.md
docs/engineering/STATIC_ANALYSIS.md
docs/engineering/coverage-baseline.json
docs/engineering/verification.json
eslint.config.mjs
lib/api.ts
lib/catalogue-scroll.ts
next.config.ts
package-lock.json
package.json
scripts/quality-tools.json
scripts/quality.py
scripts/requirements-quality.txt
scripts/verify-quality-gates.py
tests/api.test.mjs
tsconfig.json
```

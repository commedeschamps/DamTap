# Code quality and developer workflow

Verified target: Java 17, checked-in Maven Wrapper 3.9.9, Node.js 24, npm lockfile, Python 3.9+ and Make on macOS/Linux (Windows: WSL/Git Bash or the direct commands below). Do not weaken types, assertions or business/security checks to satisfy a tool. The frontend remains a mock UI; this work does not enable checkout or redesign it.

## Commands

```sh
export BACKEND_URL=http://127.0.0.1:18080  # local test origin for Next.js
make check                  # repository checks + clean backend verify + frontend lint/types/tests/build
make format                 # write Python, Java and Prettier-owned files
make format-check           # validate the same files without rewriting source
python3 scripts/quality.py readability  # non-blocking line-length review
make lint                   # repository, Java analyzers, frontend lint and typecheck
make test                   # ordinary backend and frontend tests
make integration            # PostgreSQL integration suite; Docker or explicit disposable test DB
make security               # redacted history scan, backend OSV, npm audit
make build                  # backend verify/JAR and Next.js production build
```

`make check` uses disposable H2 tests, not the local application database. On macOS Make selects installed Java 17 when JAVA_HOME is unset; explicit JAVA_HOME is respected. Other platforms must select Java 17. Maven Enforcer rejects unsupported Java/Maven versions. For restricted environments use `make check MAVEN_ARGS=-Dmaven.repo.local=/path/to/writable/cache`. Standard commands remain:

```sh
cd backend
./mvnw verify
./mvnw spotless:check
./mvnw spotless:apply          # modifies Java files
./mvnw -Ppostgres-it verify
```

```sh
npm ci
npm run format:check
npm run lint
npm run lint:fix              # modifies fixable source
npm run typecheck
npm test
npm run build
```

Typecheck runs `next typegen && tsc --noEmit`, so it works before a production build on a fresh checkout. TypeScript strict mode is preserved; fallthrough and consistent filename casing checks are explicit. ESLint uses the Next.js flat presets (React, Hooks, accessibility, Core Web Vitals) plus recommended type-aware TypeScript rules and unsafe-assertion detection. Typed rules apply to app/components/data/features/shared/lib/proxy/Next config, not JS test/config files or generated output. No application files or React rules are broadly excluded. Warnings fail through `--max-warnings=0`.

## Readable changes

Aim for 80 columns. Review lines over 120 individually. Keep strings, identifiers and SQL intact where splitting risks errors. Prefer named conditions and early returns over deep ternaries. Separate setup, validation, side effects and assertions with blank lines. Keep JSX hierarchy visible, check text boundaries and use one CSS declaration per line. Separate independent rules without sorting declarations. Group long utility lists into complete class strings joined by a space. Retain conditional classes and cascade order.

Run `make format` locally and review the diff before finishing a change. Use `npm run lint:fix` separately when you intend to apply ESLint fixes. Avoid formatter-ignore directives. Document genuine ownership exceptions and keep generated output out of the source set.

The pinned Prettier CLI reads `prettier.config.mjs` and `.prettierignore`. The XML override applies only to Maven and static-analysis configuration. It preserves text whitespace and attribute order. The Tailwind plugin reads `app/globals.css` for script files. Use the workspace Prettier extension for supported web files and the Make commands for the complete check. Ruff runs from the hash-locked Python environment in `.cache/quality`. The first run can require network access. Java format-on-save is disabled in workspace settings so that Spotless remains authoritative.

## Responsibilities and pinned versions

| Tool                                    | Version                         | Responsibility                                                                                   |
| --------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------ |
| Prettier / Tailwind plugin / XML plugin | 3.8.1 / 0.6.14 / 3.4.2          | Web source, Markdown, data, YAML and backend XML                                                 |
| Ruff                                    | 0.14.10                         | Python scripts in scripts and backend/scripts                                                    |
| Spotless / Google Java Format           | 2.46.1 / 1.25.2                 | Java formatting/import ordering, unused imports, LF, trailing whitespace and final newline       |
| SpotBugs / Find Security Bugs           | 4.10.5.0 / 1.14.0               | Bytecode correctness and security data-flow patterns; Max effort, Low threshold                  |
| Maven PMD / engine                      | 3.28.0 / 7.17.0                 | Curated source correctness/design/performance/multithreading rules                               |
| CPD (same PMD engine)                   | 150-token threshold             | Meaningful production-code duplication                                                           |
| Maven Enforcer                          | 3.7.0                           | Java 17, Maven [3.9.9,4), dependency convergence, release dependencies, explicit plugin versions |
| JaCoCo                                  | 0.8.16                          | Separate ordinary/PostgreSQL HTML/XML coverage and measured ordinary-suite thresholds            |
| ArchUnit                                | existing 1.4.1                  | 19 production architecture rules plus bad-code regression fixtures                               |
| ESLint / TypeScript ESLint              | lockfile 9.39.5 / pinned 8.74.0 | Next/React/a11y and type-aware correctness; no unresolved warnings                               |
| TypeScript                              | lockfile 5.9.3                  | Strict compiler checks and generated Next route types                                            |
| actionlint / Gitleaks                   | 1.7.12 / 8.30.1                 | Workflow validation; redacted current-source/full-history secret scanning                        |
| yamllint / PyYAML / pathspec            | 1.37.1 / 6.0.3 / 0.12.1         | YAML syntax/duplicate keys and curated repository conventions                                    |
| Existing OSV / npm audit                | live advisory services          | Backend runtime Maven and npm dependency advisories                                              |

Java plugin releases were resolved from Maven Central and executed on Java 17/Maven 3.9.9. PMD's engine version is fixed by the pinned plugin. SpotBugs includes the pinned FindSecBugs extension without replacing Spring dependency management. Enforcer convergence passed without dependency exclusions; the previously implicit Maven Site Plugin is explicitly managed at 3.21.0. Existing security overrides and Spring BOM remain intact. JAR metadata has a fixed output timestamp; cross-platform byte-for-byte reproducibility is not claimed. Checkstyle and a second formatter were not added because they would overlap existing formatting/architecture rules.

Python bootstrap downloads CLI archives only from official pinned GitHub releases, verifies committed SHA-256 values, and extracts only the expected executable. YAML dependencies are fully pinned with pip `--require-hashes`. Everything installs under ignored `.cache/quality`; no global installation or credentials are needed. First use requires network access. CLI manifests cover macOS/Linux/Windows amd64/arm64; this session executed macOS arm64, not every platform.

## Coverage baseline and policy

A separate temporary copy of original commit 0591654 was instrumented before introducing thresholds. All 46 original ordinary tests passed. [coverage-baseline.json](coverage-baseline.json) records actual counters; no explicit production/DTO/business exclusions exist. Standard JaCoCo compiler-generated-code filters still apply.

| Scope          | Baseline lines / branches | Blocking minimum lines / branches | Current ordinary lines / branches |
| -------------- | ------------------------- | --------------------------------- | --------------------------------- |
| Entire backend | 88.20% / 69.62%           | 85% / 65%                         | 88.56% / 71.97%                   |
| Pricing        | 92.59% / 71.88%           | 90% / 70%                         | 92.59% / 71.88%                   |
| Reservations   | 97.22% / 66.67%           | 95% / 65%                         | 97.22% / 66.67%                   |
| Security       | 89.86% / 83.75%           | 85% / 80%                         | 90.14% / 83.75%                   |
| Offers         | 88.24% / 66.67%           | 85% / 65%                         | 89.12% / 77.36%                   |

Unit/API/security and PostgreSQL processes use distinct `jacoco-ut.exec` and `jacoco-it.exec`, with append=false, one reused fork per suite. Ordinary reports/checks use only the current ordinary execution file. An old PostgreSQL file cannot inflate the ordinary gate. Reports: `backend/target/site/jacoco/index.html` / `jacoco.xml`; optional PostgreSQL equivalents under `site/jacoco-it`. PostgreSQL-only coverage was measured independently at 82.42% lines / 52.30% branches; it is not the ordinary-suite threshold input. These suites intentionally cover different paths. Keep `clean verify` in CI; do not skip tests when claiming coverage. Package includes and global failure thresholds are tested by controlled probes.

## IDE and troubleshooting

IntelliJ: project SDK 17, import Maven, delegate verification to Maven, and use Spotless/google-java-format rather than an additional style. VS Code: use project ESLint/TypeScript and Java 17; generated `.next` and `backend/target` are not source. Formatter/autofix on save is optional; CI is authoritative. Inspect SpotBugs SARIF/XML, PMD XML/HTML and JaCoCo HTML to navigate findings.

If frontend type resolution fails with directories such as `node_modules/@types/node 2`, restore with npm ci; do not hide errors with type/compiler exclusions. If generated route types are missing, run npm run typecheck. If Java reports an unsupported toolchain, select JAVA_HOME 17. If analyzers cannot download dependencies, fix the network/cache; do not turn off the gate. One local test-class loading failure and later class/coverage-ID mismatches were observed in shared target output; no source defect or external writer was established. A clean rerun and an isolated full build passed. Avoid overlapping compilers writing the same output; make check performs a clean backend verification. The final clean ordinary and PostgreSQL runs passed. Docker-less PostgreSQL testing uses the existing explicitly disposable `damtap_refactor_test` path documented in [backend testing](../backend/TESTING.md).

Before a PR, run make check and the appropriate PostgreSQL/security checks; explain any findings/exceptions. No pre-commit hooks are forcibly installed. See [QUALITY_GATES.md](QUALITY_GATES.md), [STATIC_ANALYSIS.md](STATIC_ANALYSIS.md), [SECURITY_SCANNING.md](SECURITY_SCANNING.md) and [security scanning](SECURITY_SCANNING.md) for exact enforcement, suppressions, evidence and remaining limitations.

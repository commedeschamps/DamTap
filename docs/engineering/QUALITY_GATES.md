# Quality gate policy and CI

## Blocking checks

Formatting/import/line-ending violations; Java compilation/toolchain/dependency convergence failures; unsuppressed SpotBugs/FindSecBugs findings at all configured priorities; curated PMD findings; CPD duplicates of at least 150 tokens; architecture violations; failed ordinary/PostgreSQL tests; agreed line/branch coverage minima; TypeScript errors; ESLint errors or any warnings; invalid YAML/workflows; secret findings; unreviewed/expired OSV advisories; npm audit findings at any severity; incomplete scanners; and Docker image build failure in the Docker-enabled CI environment block their jobs. Network/API failure is not interpreted as a clean security result.

PMD's `AvoidInstantiatingObjectsInLoops` is an explicit non-blocking review report, because allocating one Offer per seed item is necessary. Curated complexity ceilings are blocking (cognitive 25, method cyclomatic 15, class cyclomatic 80). Raise strictness only after measured review; do not add noisy stylistic rules for their own sake. Checkstyle is intentionally absent. Generic lint does not prove stock, ownership, rollback or food safety: behavioral tests and PostgreSQL constraints remain mandatory.

## Existing workflows, extended

`.github/workflows/backend.yml` retains the `verify` job. One clean Maven invocation runs formatting, Enforcer, SpotBugs/FindSecBugs, PMD/CPD/review, ordinary tests, 19 architecture checks and PostgreSQL tests through Testcontainers, plus separate coverage reports. It then runs existing OSV policy, Compose validation and the non-root image build. No duplicate backend integration pipeline was added.

`.github/workflows/ci.yml` retains `frontend-checks` with display name **Lint and production build**, running `npm run format:check`, typecheck, JUnit-producing tests and npm audit. The added **Repository security and workflow checks** job checks Python formatting with Ruff and runs pinned YAML/actionlint and redacted Gitleaks current-source/full-history scans. Directories/reports are created in ignored output paths. All third-party actions are pinned to resolved 40-character commit SHAs with version comments; checkout credentials are not persisted. Permissions are contents:read. Maven/npm caching is retained; tooling caches do not need secrets. Concurrency cancels stale runs for each workflow/PR or ref. No continue-on-error conceals a mandatory failure.

Both workflows run for PRs targeting main, relevant development/main pushes, manual dispatch and weekly scans. Required workflows deliberately have no top-level path filter, so a skipped path-filtered workflow cannot leave a protected PR waiting forever. Reports use if:always() and explicit paths: Surefire/Failsafe, SpotBugs XML/SARIF, PMD/CPD/review, JaCoCo HTML/XML, OSV, frontend lint/JUnit and redacted Gitleaks JSON. The upload list never includes .env files or the entire tool/cache tree. CI never calls make format, spotless:apply or lint:fix. git diff --exit-code checks that jobs leave tracked source unchanged.

Remote CI was not executed in this session and Docker daemon was unavailable locally. Image builds/Testcontainers startup are configured CI responsibilities, not locally claimed successes. Real local PostgreSQL verified database semantics independently.

## main Ruleset / branch protection (manual administrator step)

No remote protection settings were modified or claimed enabled. A repository administrator should configure a main Ruleset to require pull requests and these existing/new job statuses:

- `verify` (DamTap Backend CI)
- `Lint and production build` (DamTap Frontend CI)
- `Repository security and workflow checks` (DamTap Frontend CI)

Use the exact status contexts emitted after the first remote runs. Require branches to be current, block force pushes/deletion, require review of quality/security configuration changes, and restrict bypass rights. Add merge-queue/merge_group triggers if a merge queue is later adopted; none is configured by inference. CI files alone cannot prevent direct pushes or certify merge protection.

## Suppressions and contribution policy

Never broadly disable rules, exclude normal application source, remove tests/assertions, exclude business logic from coverage or use continue-on-error to pass a gate. A suppression must identify exact rule/pattern, class/method/location, technical evidence, owner/reviewer and review/expiry date when applicable. Static matcher exceptions are reviewed by the backend code owner/PR reviewer; the author cannot rely on a tool to declare them harmless. Current exact entries and prerequisites are documented in STATIC_ANALYSIS.md. Dependency exceptions retain evidence, exact versions, applicability and enforced expiration in SECURITY_SCANNING.md. Gitleaks and npm have no project-specific exceptions. Reassess when authentication, domain boundaries or rendering dependencies change.

A PR should describe findings/fixes, meaningful test results, coverage effects and any deliberate remaining review item. Changes to rules, thresholds or exception files need explicit reviewer attention. A new warning should be fixed or explained narrowly, not hidden by changing the global policy. CI remains authoritative even if an optional local hook/editor passes.

## Controlled violation checks

With the documented Java/Maven/Node toolchain and npm dependencies installed, run:

```sh
python3 scripts/verify-quality-gates.py
# Optional writable Maven cache and live known-vulnerable-coordinate probe:
python3 scripts/verify-quality-gates.py --maven-repo /path/to/cache --network
```

The script copies backend code into a disposable directory outside the active workspace, uses ESLint stdin for real typed source filenames, and removes fixtures. It confirms nonzero exit and expected rule evidence for Spotless, Java compilation, null dereference, MD5 security detection, PMD empty catch, CPD duplication, Enforcer, global and pricing-package coverage, floating Promise, warning-only JSX, TypeScript, YAML, workflow and synthetic-secret failures. Existing JUnit regression tests assert real ArchUnit violations for persistence controllers, floating prices, system time and mutable snapshots. Optional network controls check a known affected public Maven coordinate and an npm lockfile containing an affected lodash version (lock-only, no dependency code installed/executed). Coverage controls first run a successful clean ordinary suite and normal thresholds inside that copy, preventing stale/mismatched class data from masquerading as an expected failure. Reports under .cache/quality/probes include 18 controls; the synthetic secret is never a real credential and output is redacted. Failure of a probe itself is an error, not a successful test of a quality gate.

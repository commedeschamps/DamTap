# Security scanning and exception policy

## Commands and scope

```sh
python3 scripts/quality.py bootstrap       # optional eager, local checksum-verified installs
python3 scripts/quality.py repository      # YAML, actionlint, non-ignored source secret scan
python3 scripts/quality.py secrets-history # full fetched Git history, redacted
make security                             # above + OSV backend runtime + npm audit
```

`quality.py` obtains pinned official actionlint 1.7.12/Gitleaks 8.30.1 archives, checks committed SHA-256 and installs under ignored cache; YAML packages use fully pinned hashed requirements. No arbitrary archive paths are extracted and no global package install is required. First run/network failure blocks instead of silently skipping. YAML checks tracked/new non-ignored YAML; actionlint validates workflow schema, expressions/action inputs. Optional shellcheck integration depends on its local availability and is not a separately certified pinned shell-analysis gate.

Gitleaks uses upstream defaults via .gitleaks.toml with no project-specific allowlist. The worktree scan snapshots tracked and new non-ignored regular files, so modified/uncommitted source is included without traversing node_modules, local databases, ignored .env files or personal caches. A secret force-added to Git remains tracked and is scanned regardless of .gitignore. History scan uses all fetched refs/commits; CI checks out full history. `--redact=100` applies to logs/JSON; only explicitly redacted report paths are uploaded. Scanning cannot prove absence of every possible secret format. If a real secret is found, share only file/line/rule safely, stop publication and rotate it; do not copy its value into comments, tickets or reports. This session found no leaks in current files or the 39-commit pre-change history. A synthetic GitHub-format canary was detected with nonzero exit and its report redaction verified.

Backend FindSecBugs is a blocking SpotBugs extension, separate from dependency scanning. Its reviewed exact framework exceptions are in [STATIC_ANALYSIS.md](STATIC_ANALYSIS.md). Stateful-cookie CSRF concerns are not dismissed globally: current API is stateless, and regressions test that cookie-only requests and unmapped ADMIN/PARTNER role claims grant no access. Maintain all existing OIDC/owner/admin/admission/transaction guards.

## Dependency checks

The existing runtime OSV scanner and reviewed-advisory policy are preserved unchanged:

```sh
cd backend
./mvnw dependency:list -DincludeScope=runtime -DoutputFile=target/dependencies.txt
python3 scripts/audit-dependencies.py
# From repository root:
npm audit --audit-level=info
```

OSV sends public Maven package/version coordinates only; a complete scan reports all findings and exact reviewed entries. New/expired/unreviewed findings and network/protocol failure block CI. npm audit blocks every reported severity, including informational findings; there is no implicit severity-based exception. Current scan: 98 runtime Maven packages; three reviewed Spring advisories across two packages, no new unreviewed findings. npm audit reports zero vulnerabilities at the measured lockfile. No automatic vulnerability suppression was added.

Existing dependency exceptions are exact Spring Framework 6.2.19 coordinates for GHSA-549f-4rpc-3rw9, GHSA-j9f9-w8pj-32f8 and GHSA-pc63-qcmh-9cmg. Applicability evidence, unsupported rendering prerequisites, vendor references and follow-up are in [backend security](../backend/SECURITY.md); existing architecture guards remain. The JSON policy enforces **2027-01-15** expiry. These dependencies remain unpatched; upgrade to a supported stack/patch before expiration. Do not extend dates or add advisories without affected-version evidence, entrypoint/applicability analysis, named review responsibility and a bounded expiration. A tool result never authorizes classifying a vulnerability harmless.

## CI security and limitations

Workflows use least privilege contents:read, non-persisted checkout credentials, resolved commit-SHA action pins, no secrets in PR commands, explicit report uploads and no continue-on-error for mandatory gates. Maven/npm caches remain scoped to dependency lock inputs. No branch protection or remote settings were modified; [QUALITY_GATES.md](QUALITY_GATES.md) lists administrator setup.

OSV runtime scanning does not cover build plugins, test-only dependencies or container images; npm audit and signature-based Gitleaks are also finite databases/patterns. A green scan is not penetration testing or production readiness. Docker image build/Testcontainers startup and remote Actions were unavailable/unexecuted locally. PostgreSQL semantics passed against a real isolated local server. Reports and dates describe actual executed checks rather than future CI success.

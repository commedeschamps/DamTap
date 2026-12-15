# Code readability standardization

15 December 2026 · `chore/code-readability-standardization` · starting commit `fa73a3f`

## Executive summary

The longest line fell from 821 to 196 characters. Lines above 120 fell from 534 to 61. The repository now checks formatting alongside lint, tests and production builds. The application keeps its existing contracts, styling system and security checks.

The starting worktree included a local authentication feature. The audit and browser checks include it. The branch commits omit those feature changes. For overlapping files, the formatting commits use independently formatted copies of the original Git versions. A clean checkout will therefore show different absolute counts.

## Baseline and method

Prettier previously targeted 110 columns, sorted Tailwind only in app TSX and components and had no CI step. Make combined Java formatting and ESLint fixes. Java already passed Spotless for all 67 files. XML plugin executions were compressed into a single line. The longest JSX tree was in Providers. Tests and fixtures had long inline objects, while shared API errors used a deeply nested conditional.

Before editing source, typecheck, 50 frontend tests and production build passed with the local test BACKEND_URL. ESLint stopped on four unused variables in a locally installed GitHub Modernize hook. With the old Prettier settings 124 owned files differed, including the locally ignored AGENTS.md. The table uses the new formatting rules on both snapshots to avoid comparing different style policies.

### Measurements

The line audit covers the same 237 paths in both snapshots. It counts Unicode characters per physical line including indentation and blank lines, excluding line terminators. P95 uses the nearest rank. The code sample includes TS, TSX, JS modules, CSS, Java, Python, XML, properties, JSON and YAML. It excludes documentation, editor metadata, lockfiles, generated manifests, assets, wrappers and migrations. Make, Docker, shell and TOML are outside this extension-based sample. Review the current checkout with `python3 scripts/quality.py readability`.

| Metric                                 | Before |  After |                                Improvement |
| -------------------------------------- | -----: | -----: | -----------------------------------------: |
| Source and configuration files         |    237 |    237 |                                 Same paths |
| Physical lines                         | 15,911 | 24,599 | 8,688 added through expansion and grouping |
| Average line length                    |  43.91 |  30.82 |                              13.09 shorter |
| Median line length                     |     34 |     25 |                                  9 shorter |
| P95 line length                        |    107 |     77 |                                 30 shorter |
| Maximum line length                    |    821 |    196 |                                625 shorter |
| Lines over 80 characters               |  2,348 |    885 |                                1,463 fewer |
| Lines over 100 characters              |  1,018 |    173 |                                  845 fewer |
| Lines over 120 characters              |    534 |     61 |                                  473 fewer |
| Lines over 150 characters              |    266 |     12 |                                  254 fewer |
| Lines over 200 characters              |    122 |      0 |                                  122 fewer |
| Files flagged for possible compression |     42 |      0 |                                   42 fewer |
| Formatting violations by file          |    170 |      0 |                               170 resolved |

The compression heuristic flags a file if a line over 120 characters contains at least three semicolons or four opening angle brackets. It is a review aid. Formatting counts use the broader formatter-owned set including Markdown. The original snapshot had 167 Prettier mismatches under the new configuration, three Ruff mismatches and zero Spotless mismatches. Each differing file counts once.

The remaining long lines include complete SQL and JPQL literals, test data, XML explanations, advisory evidence, the Tailwind source list, responsive utilities and Russian UI text. The 196-character maximum is a repository query in ReservationRepository.java. Splitting those literals can introduce whitespace errors. There is no hard length gate.

## Ownership and changes

| Scope                                                                               | Tool and decisions                                                                                                                                             |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| app, components, features, data, lib, shared, tests, scripts and root JS/TS configs | Prettier 3.8.1 and Tailwind plugin 0.6.14 with the v4 stylesheet. Keep complete class tokens together and use space joins for exceptionally long lists.        |
| CSS and modules in app, components, features and styles                             | Prettier plus manual rule separation. Declaration order, fallback order, selectors and tokens are preserved.                                                   |
| Root Markdown, docs, backend README, JSON, YAML, workflows and Compose              | Prettier with prose wrapping preserved. Existing data values remain intact.                                                                                    |
| backend/pom.xml and backend/config XML                                              | Pinned @prettier/plugin-xml 3.4.2 with preserved text whitespace. Compared element trees, attributes, values and child order before and after.                 |
| backend/src/main/java and backend/src/test/java                                     | Spotless 2.46.1 and Google Java Format 1.25.2. Reviewed controllers, services, repositories, DTOs, errors, configuration and tests. No Java edits were needed. |
| scripts and backend/scripts Python                                                  | Ruff 0.14.10, hash-pinned in the existing quality environment. Compared the Python syntax trees after automatic formatting before adding tooling commands.     |
| Makefile, properties, Dockerfile, TOML and shell                                    | EditorConfig or manual review. Preserve tabs and language-specific semantics. No blanket text rewriting.                                                       |

Prettier ignores dependencies, caches, output, agent runtimes, design packs, public artwork and provenance, generated metadata and files owned by Spotless. Maven Wrapper files, licenses and Flyway migration checksums remain untouched. The narrow ESLint runtime exception is recorded in [STATIC_ANALYSIS.md](../engineering/STATIC_ANALYSIS.md). No typed application rule, warning threshold, coverage or security gate was relaxed.

### Examples

The old Hint component placed the trigger and portal on the same return line. These excerpts omit the portal contents for brevity.

Original excerpt

```text
return <Tooltip.Root><Tooltip.Trigger asChild>{children}</Tooltip.Trigger><Tooltip.Portal>…</Tooltip.Portal></Tooltip.Root>;
```

Formatted excerpt

```tsx
return (
  <Tooltip.Root>
    <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
    <Tooltip.Portal>…</Tooltip.Portal>
  </Tooltip.Root>
);
```

In Hero.module.css the original rule was `.controls .dot { width: clamp(24px, 2cqw, 28px); }`. It now reads as follows.

```css
.controls .dot {
  width: clamp(24px, 2cqw, 28px);
}
```

Catalogue builds filter chips with explicit conditions in their original order. The price caption joins the applicable bounds. API errors use ordered guards and a status switch. The retry decision names transient failures. Offer search builds the same space-separated query from named fields.

## Verification

- Ran the formatter twice. SHA-256 lists of tracked and non-ignored worktree files were identical after both runs. Explicit format-check passed.
- Ran make lint, make check, Maven spotless:check and verify, npm format:check, typecheck, lint, tests and production build. The ordinary Java suite passed 89 tests. The local frontend suite passed 50 tests. npm audit reported zero vulnerabilities.
- An isolated branch snapshot installed 453 packages via npm ci using a fresh temporary cache after an error in the user cache. Its format check, typecheck, lint, 47 frontend tests and production build passed without the local auth feature.
- Updated the visual test to use the existing search placeholder. The first full check exposed a font assertion tied to one literal space. It now verifies the link tag and exact preload paths across whitespace. No assertion was removed.
- Playwright exercised public routes, filtering, sorting, favorites, offer details, keyboard interactions, local auth pages, the guest account guard and outage states. The independent local full browser run passed 29 tests including the responsive suite.
- Separate demo server starts generated different pickup times. Rebuilt the original source and compared both builds against one in-memory Spring instance. Restored JSX text node boundaries around inline elements and separators. All 32 marketplace image pairs at 1440, 768 and 390 pixels matched byte for byte. All 14 loading/error pairs at seven widths from 360 to 1920 also matched. Comparing 422 homepage bounds produced no position or size differences. Local evidence is under output/playwright/styles in read-verified-original, read-verified-candidate, read-outage-before and read-outage-after.
- The exact 46-image comparison excludes authentication screenshots. Auth checks use the local worktree and do not prove a live identity provider. Chromium was used. Remote Actions, PostgreSQL integration, Docker image builds and full-history security scans were outside this local run.

## Maintenance

Set BACKEND_URL to the intended local test API, for example `http://127.0.0.1:18080`. Use Node 24, Java 17, Python 3.9+ and npm ci. Run make format, inspect the diff, then run make format-check, make lint and make check. Use npm run lint:fix separately for intentional ESLint edits. Run npm run test:integration after building with the browser test origin. See [CODE_QUALITY.md](../engineering/CODE_QUALITY.md) for setup.

EditorConfig sets LF, UTF-8, two spaces, four for Python and tabs for Make. VS Code uses an 80-column ruler and format-on-save for supported web languages. Java stays with Spotless. CI checks Prettier after npm ci, Ruff in repository checks and Java in Maven verify. No formatter writes source in CI.

Formatting-only commits suitable for individual git blame review are 58ee492, 8f59db6, 799f499 and 5b12578. Review f16e117 and 07284a3 normally because they include manual edits.

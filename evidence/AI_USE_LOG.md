# AI Use Statement and Prompt Log (PA2)

In accordance with Capstone Project (CP 2026) Section 7, this document records the AI tools used during PA2 preparation, their exact scope, human verification steps, and key prompts (with all secrets and personal data omitted).

## Tools and purpose

| Tool         | Purpose                                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OpenAI Codex | Assisted with earlier refactoring, test scaffolding, static-analysis configuration, and traceability review against repository artifacts.                                       |
| Antigravity  | Assisted with PA2 report redesign into monochrome academic Word format, editable SVG diagram drafting, backend PRs (#4–#7, #14–#19), cloud stack setup, and E2E testing/triage. |

## Human ownership and verification

- All architectural decisions, scope trade-offs, requirement priorities, and risk estimates were reviewed and approved by the team (Rakhman Seidigali, Rakhat Shomanov, Alizhan Kenesbay).
- Every code change went through feature branches, Pull Requests, automated local and GitHub Actions quality gates (`spotless`, `spotbugs`, `pmd`, `cpd`, `ArchUnit`, `JaCoCo`, `eslint`, `tsc`, `prettier`, `gitleaks`, `actionlint`, `yamllint`, and Playwright).
- Test results cited in `evidence/POC.md` and `evidence/poc-failsafe.txt` come verbatim from actual Maven / GitHub Actions executions; no test output, citations, or commit records were fabricated.

## Key prompts (summary, credentials redacted)

1. **PA2 redesign & rubric alignment:** Review the teammate's PA2 PDF draft against `PA2 Project Plan Requirements and Design (1).docx`, remove AI-sounding filler, redraw diagrams as editable `.svg` sources in strict monochrome academic style, and rebuild a 10-page native Microsoft Word report (`.docx`) with clean metadata.
2. **Backend defense & OIDC readiness (PR #15–#19):** Add declared safe-consumption deadlines (`V10`), dynamic pricing priority profiles (`V11`), local Keycloak compose overlay, Logto `ES384` / RFC 8707 `resource` / `first_screen=register` compatibility, Spring Security `at+jwt` support, and Tomcat `10.1.63` + Spring 6.2/3.5 OSV review.
3. **Cloud deployment & live E2E verification:** Wire Neon PostgreSQL 17, Logto Cloud OIDC, Render Spring Boot container, and Vercel Next.js frontend; seed synthetic Astana offers into Neon; verify live registration, booking, history, cancellation/stock restoration, and logout.
4. **Repository evidence & immutable tag:** Extract verbatim PostgreSQL Failsafe CI logs into `evidence/poc-failsafe.txt`, commit editable `.svg` diagrams and UI captures, add this log, pass CI, merge into `main`, and push the immutable Git tag `pa2`.

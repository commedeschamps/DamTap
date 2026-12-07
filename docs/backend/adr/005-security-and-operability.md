# ADR 005 — Preserve identity controls; keep operations small

Status: accepted, 2026-12-06.

Decision: preserve trusted OIDC validation, owner filters and admin key gating; do not trust unmapped role claims. Add typed request/CORS configuration, generated request IDs, health/readiness and internal transaction metrics. Expose health only; use structured production logs. Keep rate limiting local and document ingress requirements. OpenAPI/Swagger is dev-only and describes separate bearer/admin-key schemes.

Alternatives: replacing identity with homemade JWT issuance or default passwords weakens existing guarantees. Redis/distributed tracing and a full monitoring platform lack an immediate requirement. Actuator/Micrometer are sufficient application-side instrumentation for this stage.

Three non-applicable-at-current-entrypoints Spring advisories remain explicitly reported, bounded by architecture checks and expiring review records. Compatible library fixes are applied. A coordinated Boot 4 upgrade is separate follow-up; forcing Spring 7 under Boot 3 would be unsupported. Exceptions do not make dependencies patched or the deployment production-ready.

Springdoc's [compatibility matrix](https://springdoc.org/v2/#what-is-the-compatibility-matrix-of-springdoc-openapi-with-spring-boot) supports the selected 2.10.x line with Boot 3.5. Google Java Format/Spotless provide consistent Java formatting; ArchUnit supplies lightweight architecture static analysis.

# 003 — Decoder-required HTTP

Accepted 2026-12-09. Use fetch plus small manual unknown-input validators, no new
schema dependency for the two read DTOs. Direct server-only reads and same-origin
browser rewrite share ApiError. Retain RFC9457/status/request ID internally; show
safe Russian messages. Timeout 8s; transient safe reads retry once; writes never
retry. Reject invalid success JSON/schema and cross-origin response redirects.

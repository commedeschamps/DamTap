# 004 — Bounded freshness

Accepted 2026-12-09. Dynamic routes and no-store reads avoid static inventory. React
request cache deduplicates metadata/detail only within a render request. Visible
home/catalogue refresh once per minute; detail revalidates its RSC route. Hide tabs
pause polling. Abort and ignore obsolete filter requests. Shared timer subscriptions
remain; cards do not fetch individually. Prices are snapshots until next refresh,
not promises about future discounts or stock. Static is the default. Dynamic deployments return the effective price for the current request.

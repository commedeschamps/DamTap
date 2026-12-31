# ADR 003 — One pessimistic offer lock

Status: accepted, 2026-12-06.

Decision: preserve PESSIMISTIC_WRITE on the offer in the reservation transaction. Check the customer's aggregate quota while holding it, quote the server price, update stock and insert an immutable price snapshot before commit. All future stock/current-price writers must acquire the same lock. PostgreSQL constraints supplement business checks. No @Version/distributed lock is added.

Alternatives: optimistic retry would need coordinated quota/conflict handling; atomic stock decrement alone does not serialize the per-customer aggregate quota; distributed locks add infrastructure and can diverge from DB transactions.

Consequences: writes to a popular offer serialize. Lock/statement timeouts bound waiting; conflicting requests retry. Keep transactions short and avoid remote calls under the lock. The API now supports customer-scoped idempotency keys as documented in the [REST contract](../API.md). Managed booking additionally locks the restaurant before the offer to serialize suspension.

# Backend architecture

DamTap is one Spring Boot 3.5 application and one relational database. Feature packages replace the previous flat package and MarketplaceService. This is a pragmatic modular monolith, not a fully isolated domain model: small modules keep JPA entities, DTO records, repositories and application services together. Entities accept their feature's immutable creation input; domain errors use the shared HTTP-aware error helper. This avoids duplicating thin layers while leaving clear extraction points if complexity grows.

## Responsibilities and boundaries

| Package     | Responsibility                                                                            | Allowed business dependencies                 |
| ----------- | ----------------------------------------------------------------------------------------- | --------------------------------------------- |
| offer       | Catalogue SQL, offer creation, eligibility/inventory, demo seeding                        | pricing context, shared                       |
| reservation | Owner-only receipts, quotas, stock transaction, confirmed price snapshot, outcome metrics | offer service/entity, pricing service, shared |
| partner     | Verified-email onboarding applications and admin views                                    | shared                                        |
| analytics   | Restaurant-scoped reporting over current reservation outcomes and confirmed prices        | restaurant service, shared                    |
| pricing     | Server-owned context, strategy contract, static quote and price/eligibility guards        | shared                                        |
| security    | OIDC validation, admin access, bounded admission/body guard                               | config, shared                                |
| config      | Profile guards, typed request/CORS properties, OpenAPI                                    | framework only                                |
| shared      | Problem Details, page envelope, request IDs, legacy health route                          | framework only                                |

Repositories stay inside their owning feature in production code. ReservationService obtains the managed Offer through OfferService.lockForReservation, which requires an existing write transaction. The reservation-to-offer JPA relation is deliberate: both modules share one database and transaction. Returning a managed entity internally is acceptable at this explicit boundary; controllers never return or reference entities. There are no public generic entity setters. API DTOs are immutable records, separately named Input/View/Receipt.

Analytics checks membership through RestaurantService. Its read-only JDBC queries aggregate the shared offer, reservation and location tables without importing their entities or repositories. Each report keeps membership, metrics and page counts in one repeatable-read transaction. Reservation-status or ownership schema changes must preserve the reporting queries.

On local PostgreSQL 17.10, `EXPLAIN (ANALYZE, BUFFERS)` covered summary, daily, offer and location queries with 100 restaurants, 400 locations, 12,000 offers and 720,000 synthetic reservations. Individual queries took 0.02–22.4 ms for a 31-day report, 0.02–74.0 ms for a 365-day report and 0.02–5.4 ms for a 365-day report filtered to one location. Short-range plans used the existing restaurant and reservation-history indexes. Broader unfiltered plans often chose a parallel reservation scan. These timings describe the local fixture. The analytics module uses the existing schema and indexes.

ArchUnit checks cycles, repository access, controller persistence/entity dependencies, pricing/shared direction and exclusions relevant to reviewed Spring advisories. External OIDC owns identity; venue remains display text.

```mermaid
flowchart LR
  Client --> Security[Security filters]
  Security --> OfferController --> OfferService --> OfferCatalogue
  OfferCatalogue --> DB[(PostgreSQL / local H2)]
  Security --> ReservationController --> ReservationService
  ReservationService --> OfferService
  ReservationService --> PricingService --> PricingStrategy
  ReservationService --> ReservationRepository --> DB
  OfferService --> OfferRepository --> DB
  Security --> PartnerController --> PartnerApplicationService --> PartnerRepository --> DB
```

## Reservation transaction

ReservationService.reserve is one read-committed write transaction. It locks the offer row pessimistically, checks expiry/stock, reads the customer's accumulated portions under that same lock, checks the three-portion quota, quotes server pricing, decrements inventory and inserts the reservation with the confirmed price. The quote uses an injected UTC Clock after lock acquisition; expired/sold-out offers remain ineligible. Constraints provide an additional inventory/price integrity barrier. A failed insert or surrounding transaction rolls back both changes. Completion callbacks count committed/rolled-back transactions; returning from an internal method alone is not counted as success.

```mermaid
sequenceDiagram
  participant C as Customer
  participant S as ReservationService
  participant O as OfferService
  participant D as Database
  participant P as PricingService
  C->>S: reserve(offerId, quantity), verified subject
  S->>D: begin transaction
  S->>O: lockForReservation (MANDATORY)
  O->>D: SELECT offer FOR UPDATE
  S->>S: expiry + inventory checks
  S->>D: SUM(quantity) for offer and subject
  S->>S: enforce quota <= 3
  S->>P: quote(server context)
  P-->>S: guarded static unit price + Clock instant
  S->>D: update stock, insert price snapshot
  D-->>S: commit or rollback (release lock)
  S-->>C: 201 receipt / sanitized problem
```

No optimistic version field or distributed lock competes with the row lock. All future price/stock writers must take the same lock. Partner application deduplication uses unique applicant/email keys; a concurrent loser receives a sanitized 409 and may retry to retrieve the original receipt. Reservation creation is not idempotent: retries can create a second reservation within quota. Add a scoped idempotency key before payment integration; do not claim payment/order semantics today.

## Pricing roadmap

Current strategy always returns current server price. New offers persist actual initial price/inventory and a conservative minimum equal to that initial price. Legacy historical values remain absent. Whole-KZT integers avoid floating-point money errors; current limits keep totals within int range. If fractional currencies are introduced, migrate explicitly to minor-unit long or BigDecimal with a rounding policy.

A future validated strategy implements PricingStrategy; PricingService retains eligibility/minimum/retail bounds. Do not let an experiment select its own safety rules. Introduce partner-approved floor updates, audit/history and policy versioning before enabling dynamic prices. Compute inventory/time rules first with Clock; add genuine sales/demand data only after collection, consent/retention decisions and evaluation. No pricing scheduler, fabricated demand, ML or arbitrary discount curve is implemented. Persist price history with effective time and strategy version in a future migration; use reservation snapshots as immutable realized prices. Compare candidate strategies offline or in shadow mode before controlled rollout.

## Observability

Actuator supplies health/liveness/readiness, HTTP and connection-pool instrumentation. Readiness includes database health. Only health is exposed over HTTP, without component details; metrics remain internal. `damtap.reservation.transactions` has outcome labels committed/rolled_back, without identity labels. Each request receives a generated X-Request-ID stored in MDC. prod uses structured Logstash JSON logging. Raw SQL errors, tokens, bodies and credentials are not deliberately logged; the exception fallback logs only the exception class. Ingress observability and multi-process rate control remain deployment responsibilities.

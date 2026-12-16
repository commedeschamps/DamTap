# REST API contracts

Base `/api`. UTF-8 JSON, ISO-8601 timestamps, string identifiers, whole KZT prices. The frontend consumes public catalogue/detail endpoints; authentication, checkout and partner submission remain disconnected. Domain types live in `features/offers/model/offer.ts`. Optional frontend subcategory/generated-image metadata still has no backend equivalent.

| Method | Path                              | Authentication                       | Success                                           |
| ------ | --------------------------------- | ------------------------------------ | ------------------------------------------------- |
| GET    | /health                           | public                               | 200 legacy static status                          |
| GET    | /offers                           | public                               | 200 OfferView[] (legacy, unbounded)               |
| GET    | /v2/offers                        | public                               | 200 PageResponse<OfferView>                       |
| GET    | /offers/{id}                      | public                               | 200 OfferView; expired detail remains readable    |
| GET    | /reservations                     | owner bearer JWT                     | 200 ReservationView[]                             |
| POST   | /reservations                     | verified bearer JWT                  | 201 ReservationView, Location header              |
| GET    | /reservations/{uuid}              | owner bearer JWT                     | 200 ReservationView; 404 for missing/other owner  |
| POST   | /reservations/{uuid}/cancel       | owner bearer JWT                     | 200 ReservationView (`CANCELLED`, restores stock) |
| POST   | /admin/reservations/{uuid}/pickup | X-Admin-Key                          | 200 ReservationView (`PICKED_UP`)                 |
| POST   | /partner-applications             | bearer JWT + matching verified email | 201 PartnerReceipt (repeat returns same receipt)  |
| POST   | /admin/offers                     | X-Admin-Key                          | 201 OfferView, Location header                    |
| POST   | /admin/offers/{id}/pricing        | X-Admin-Key                          | 200 OfferView (records OfferPriceHistory)         |
| GET    | /admin/offers/{id}/price-history  | X-Admin-Key                          | 200 OfferPriceHistoryView[]                       |
| GET    | /admin/partner-applications       | X-Admin-Key                          | 200 PartnerView[] (legacy, unbounded)             |
| GET    | /admin/v2/partner-applications    | X-Admin-Key                          | 200 PageResponse<PartnerView>                     |

Catalogue query: `q` up to 200 characters (literal case-insensitive substring over title/venue/district/address/Астана), `category` all/ready/bakery/fruits/dairy/meat/groceries/drinks, `sort` recommended/distance/price/ending/discount. Only active offers with positive stock are listed. SQL wildcards `%`, `_` and the escape character are escaped literally. Discount sort uses a floating ratio for ordering only, never monetary calculations. Ties are stabilized by createdAt/id. Cyrillic search is exercised on H2 and PostgreSQL UTF-8; arbitrary database collation equivalence is not guaranteed.

Paged routes add `page` (zero-based, 0..100000; default 0) and `size` (1..100; default 20). Envelope: `{"items":[],"page":0,"size":20,"totalElements":0}`. Arrays are deliberately retained for compatibility; migrate clients to v2 before retiring them. Concurrent writes/expiry can affect count and results at read-committed isolation; these are catalogue pages, not inventory guarantees.

Reservation input: `{"offerId":"1","quantity":1}`. Unknown fields, including client price, are rejected. Response fields: id, offerId, title, venue, address, quantity, unitPrice, totalPrice, quantityLeft, pickupStartsAt, endsAt, createdAt, status (`ACTIVE`, `CANCELLED`, `PICKED_UP`), cancelledAt, pickedUpAt. Quantity is requested as 1..10 for compatibility, but cumulative active/picked-up per-customer quota is 3; cancelling an `ACTIVE` reservation before `endsAt` under the offer row lock sets `CANCELLED`, restores reserved portions back into `quantityLeft`, and frees the customer's quota. Stock/expiry errors take precedence as before. Price is authoritative server data and is snapshotted on creation. Current venue/address/remaining-stock values are read from the offer; only confirmed unit price is historical.

Partner input: venue (1..100 nonblank), email (valid, up to 254). Receipt includes only id and createdAt. Admin view adds venue/email. A verified email does not prove business ownership. Offer input fields and limits are documented in generated OpenAPI; `POST /api/admin/offers` also accepts optional `minimumPrice` (`1..price`, defaulting to `price`), and `app.pricing.strategy` (`static` by default, or `dynamic` for time-and-inventory markdown) controls reservation price calculation and live `OfferView.price` quotes in catalogue/detail responses (expired or sold-out detail responses retain their stored price). `POST /api/admin/offers/{id}/pricing` updates base `price` and optional `minimumPrice` under the offer row lock and records an immutable audit entry in `offer_price_history` readable via `GET /api/admin/offers/{id}/price-history`. The image path accepts only local `/images/<filename>` or `/images/food/<filename>` raster assets. No remote URL, arbitrary folder or path traversal is accepted.

Errors use RFC 9457 Problem Details with type/title/status/detail and a top-level stable `code` equal to the HTTP status name (for example BAD_REQUEST, CONFLICT, SERVICE_UNAVAILABLE). Field validation adds an `errors` object. Existing detail/status consumers still work. 400 covers invalid JSON/fields/query; 401 invalid/missing auth when configured; 403 email/CORS rejection; 404 missing/other owner; 409 stock/expiry/uniqueness/lock conflicts; 413 oversized body; 429 quotas/rate admission; 503 disabled identity/admin operations. Rate-admission 429 includes Retry-After: 60; the business lifetime portion quota does not imply a one-minute reset. Unexpected failures return generic 500 without exception messages. Framework CORS rejection uses its standard 403 response, not the application Problem Details envelope.

Development OpenAPI: `/v3/api-docs`, Swagger UI `/swagger-ui/index.html`. They are disabled in postgres/prod by default and intentionally describe separate customer bearer/admin-key schemes. OpenAPI is generated from actual DTOs/routes; business errors and provider claims are additionally described here. `/actuator/health`, `/actuator/health/liveness`, `/actuator/health/readiness` are public, detail-free probes outside `/api`. `/api/health` stays a compatibility liveness response and is not a DB readiness test.

## Frontend integration extension — 2026-12-09

V2 adds optional district (exact, <=100 chars), maxPrice (0..1000000 integer KZT),
soon (end within 7200s), ids (CSV, <=100 entries of <=36 chars), includeUnavailable
(boolean, default false). All predicates are SQL predicates before count/page.
includeUnavailable supports local favorites archive; it does not authorize a purchase.
Envelope adds categoryCounts (all and seven broad categories) under other active
predicates, excluding the selected category. Existing envelope fields are retained.

OfferView.dynamicPricing indicates that the time-and-inventory strategy is selected
and the minimum price is below the base price. Only explain the policy for active
offers with this explicit flag. It does not guarantee a future markdown.
The dev seed uses each durationHours value once relative to the injected Clock.
DEMO_MINIMUM_DURATION_HOURS defaults to zero and adds an optional test offset.
endsAt closes pickup and booking. It does not establish a product use-by date.

Active prices come through PricingService; unavailable details retain stored price.
StaticPricingStrategy remains the default; main also provides the opt-in dynamic
strategy via PRICING_STRATEGY=dynamic. Catalogue price bounds, budgets, category counts
and price or discount order use the same effective prices as the returned page.
The dynamic strategy evaluates variable-price candidates at a single instant per
request. Only changed prices enter the SQL CASE expression before pagination.
This adds a candidate query and SQL size proportional to the markdown count.
The static strategy continues to use the price column directly.
Frontend integration introduces no additional pricing algorithm or schema migrations.
The main-branch V3/V4 migrations add price history and reservation lifecycle; preserve
them when integrating the branches. Existing production security remains intact. Unverified development seed expands to the established 20 examples
only in an empty explicitly seeded development database, never in postgres/prod.

V2 also includes `districts`: distinct districts across all currently active offers,
independent of the current result page or selected filters. District controls use
this authoritative vocabulary rather than inferring options from one loaded page.

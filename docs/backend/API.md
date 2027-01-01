# REST API contracts

Base `/api`. UTF-8 JSON, ISO-8601 timestamps, string identifiers, whole KZT prices. The frontend consumes public catalogue/detail endpoints. The Next.js session gateway forwards reservation creation, paged history and cancellation. Partner application submission uses the Spring contract documented below. Domain types live in `features/offers/model/offer.ts`. Optional frontend subcategory/generated-image metadata still has no backend equivalent.

| Method | Path                              | Authentication                       | Success                                           |
| ------ | --------------------------------- | ------------------------------------ | ------------------------------------------------- |
| GET    | /health                           | public                               | 200 legacy static status                          |
| GET    | /offers                           | public                               | 200 OfferView[] (legacy, unbounded)               |
| GET    | /v2/offers                        | public                               | 200 PageResponse<OfferView>                       |
| GET    | /offers/{id}                      | public                               | 200 OfferView; expired detail remains readable    |
| GET    | /reservations                     | owner bearer JWT                     | 200 ReservationView[] (legacy)                    |
| GET    | /v2/reservations                  | owner bearer JWT                     | 200 PageResponse<ReservationView>, no-store       |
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

Compatible reservation input: `{"offerId":"1","quantity":1}`. Optional `expectedUnitPrice` is the buyer-confirmed whole-KZT unit price. The server computes the quote under the offer lock. A mismatch returns 409 `PRICE_CHANGED` with `currentUnitPrice` and leaves stock and reservations untouched. Unknown fields are rejected. Integer fields reject fractional JSON numbers. Response fields: id, offerId, title, venue, address, quantity, unitPrice, totalPrice, quantityLeft, pickupStartsAt, endsAt, createdAt, status (`ACTIVE`, `CANCELLED`, `PICKED_UP`), cancelledAt, pickedUpAt. Quantity is requested as 1..10 for compatibility, but cumulative active/picked-up per-customer quota is 3; cancelling an `ACTIVE` reservation before `endsAt` under the offer row lock sets `CANCELLED`, restores reserved portions back into `quantityLeft`, and frees the customer's quota. Stock/expiry errors take precedence as before. Price is authoritative server data and is snapshotted on creation. Current venue/address/remaining-stock values are read from the offer; only confirmed unit price is historical.

When sending a new reservation, clients can set `Idempotency-Key` to an opaque value of 1–64 ASCII letters, digits, underscores or hyphens. Use a fresh random key for each intended reservation and retry an uncertain result with the same body and key. Replaying a successful write returns 201, the same Location and the current representation of the existing reservation, including its original unit price. This applies even if the offer now has no stock or the reservation was cancelled. The customer owns the key across all offers for as long as the reservation exists. A different offer, quantity or expected price with the same key returns 409 `IDEMPOTENCY_KEY_REUSED`. Failed writes do not consume the key. Requests without the header retain their original behavior.

`GET /v2/reservations` applies the standard page and size bounds. It counts only the caller's reservations and orders them by `createdAt` descending, then by ID descending. Items and count use the same database snapshot within a request. Separate requests can see changes in the history.

Partner input: venue (1..100 nonblank), email (valid, up to 254). Receipt includes only id and createdAt. Admin view adds venue/email. A verified email does not prove business ownership. Offer input fields and limits are documented in generated OpenAPI; `POST /api/admin/offers` also accepts optional `minimumPrice` (`1..price`, defaulting to `price`) and optional `safeUntil` (`safeUntil >= endsAt`, exposed on `OfferView` as declared safe-consumption deadline), and `app.pricing.strategy` (`static` by default, or `dynamic` for time-and-inventory markdown) controls reservation price calculation and live `OfferView.price` quotes in catalogue/detail responses (expired or sold-out detail responses retain their stored price). `POST /api/admin/offers/{id}/pricing` updates base `price` and optional `minimumPrice` under the offer row lock and records an immutable audit entry in `offer_price_history` readable via `GET /api/admin/offers/{id}/price-history`. The image path accepts only local `/images/<filename>` or `/images/food/<filename>` raster assets. No remote URL, arbitrary folder or path traversal is accepted.

Errors use RFC 9457 Problem Details with type/title/status/detail and a top-level stable `code` that defaults to the HTTP status name. Reservation-specific price and key conflicts have distinct codes and type URIs. Field validation adds an `errors` object. Existing detail/status consumers still work. 400 covers invalid JSON/fields/query; 401 invalid/missing auth when configured; 403 email/CORS rejection; 404 missing/other owner; 409 stock/expiry/uniqueness/lock conflicts; 413 oversized body; 429 quotas/rate admission; 503 disabled identity/admin operations. Rate-admission 429 includes Retry-After: 60; the business lifetime portion quota does not imply a one-minute reset. Unexpected failures return generic 500 without exception messages. Framework CORS rejection uses its standard 403 response, not the application Problem Details envelope.

Development OpenAPI: `/v3/api-docs`, Swagger UI `/swagger-ui/index.html`. They are disabled in postgres/prod by default and intentionally describe separate customer bearer/admin-key schemes. OpenAPI is generated from actual DTOs/routes; business errors and provider claims are additionally described here. `/actuator/health`, `/actuator/health/liveness`, `/actuator/health/readiness` are public, detail-free probes outside `/api`. `/api/health` stays a compatibility liveness response and is not a DB readiness test.

## Catalogue v2 filters and pricing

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
StaticPricingStrategy remains the default; the API also provides the opt-in dynamic
strategy via PRICING_STRATEGY=dynamic. Catalogue price bounds, budgets, category counts
and price or discount order use the same effective prices as the returned page.
The dynamic strategy evaluates variable-price candidates at a single instant per
request. Only changed prices enter the SQL CASE expression before pagination.
This adds a candidate query and SQL size proportional to the markdown count.
The static strategy continues to use the price column directly.
Development fixtures seed only an empty database with demo seeding enabled. PostgreSQL and production profiles disable demo seeding.

V2 also includes `districts`: distinct districts across all currently active offers,
independent of the current result page or selected filters. District controls use
this authoritative vocabulary rather than inferring options from one loaded page.

## Restaurant marketplace

Spring accepts the same customer OIDC Bearer JWT for partner APIs. Membership is stored against its validated subject for the configured issuer. Moving to another issuer requires an explicit identity remapping before switching traffic. Set `ADMIN_OIDC_SUBJECTS` to a comma-separated allowlist of exact subjects from the configured issuer to enable OIDC partner administration. An empty allowlist grants no OIDC administrative access. The existing administrator key remains supported on the legacy admin routes. Partner resources are scoped to restaurant UUIDs; a missing object, or an object outside the actor's restaurant, returns 404. Staff cannot change memberships or locations and receive 403 for those operations within their own restaurant. Roles in client payloads or OIDC role claims grant no partner access.

### Partner onboarding and operations

| Method    | Path relative to `/api`                            | Contract                                                                                                                                                                                  |
| --------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST      | `/admin/partner-applications/{id}/approve`         | Administrator. Returns the existing or newly created restaurant and its OWNER role. The verified applicant becomes the owner. An application with no recorded subject cannot be approved. |
| GET       | `/partner/restaurants`                             | Signed-in subject's memberships, paged.                                                                                                                                                   |
| GET, POST | `/partner/restaurants/{restaurant}/members`        | Owner only. List is paged. POST accepts `{"subject":"…"}` and grants STAFF.                                                                                                               |
| POST      | `/partner/restaurants/{restaurant}/members/revoke` | Owner only. Accepts `{"subject":"…"}`; the owner cannot revoke ownership through this API.                                                                                                |
| GET, POST | `/partner/restaurants/{restaurant}/locations`      | Members can list. Owners create locations.                                                                                                                                                |
| PUT       | `/partner/restaurants/{restaurant}/locations/{id}` | Owner updates a location.                                                                                                                                                                 |

Locations accept `name`, `district`, `address`, an optional coordinate pair, and `hours` containing at most one interval per ISO weekday (1–7), with `opensAt` and `closesAt` as local times. These are same-day intervals in Asia/Almaty. Overnight hours, holidays, owner transfers, and subject discovery/invitation workflows need separate business rules. Published offers keep their recorded location details and pickup window when a location changes.

OIDC administrators use bounded `GET /api/administration/partner-applications` and `POST /api/administration/partner-applications/{id}/approve`. Both require a valid Bearer JWT from the configured issuer and an allowlisted subject.

### Managed offers

The public offer payload includes a `managed` boolean for partner-managed pickup
information. Consumers can treat an absent field as false when calling older backends.

Use `/api/partner/restaurants/{restaurant}/offers`. Both owner and staff can manage offers for that restaurant. GET returns paged items with `offer`, `locationId`, `status`, `basePrice`, `minimumPrice` and `pricingMode`. An optional `locationId` filters the page and its total. Use `basePrice` to edit pricing and `offer.price` for the live quote. POST creates a draft. PUT `/{id}` edits a draft. Both write inputs contain `locationId`, `title`, `category`, `image`, `price`, `oldPrice`, `minimumPrice` (optional), `quantity`, `pickupStartsAt`, `endsAt`, `pickupInstructions`, `allergens` and `pricingMode` (`STATIC` or `DYNAMIC`). The API resolves location details and validates the pickup window against opening hours.

- POST `/{id}/publish` requires a draft with positive stock and an unexpired, valid pickup window.
- POST `/{id}/withdraw` closes a live publication to further bookings. Existing reservations retain their confirmation, pickup window, and customer cancellation rights. Withdrawal is terminal for that offer.
- POST `/{id}/stock` accepts a signed integer `adjustment` to unreserved portions and uses the same offer lock as bookings. An adjustment updates unreserved stock and the managed offer's capacity together. It cannot produce negative availability or raise capacity above 10,000 portions. A client that loses the response reads current stock before applying another adjustment.
- POST `/{id}/pricing` accepts `price`, optional `minimumPrice`, `reason`, optional `pricingMode` and optional `pricingPriority` (`BALANCED`, `WASTE_REDUCTION`, `REVENUE_RECOVERY`). Selecting `STATIC` is a fixed-price override. GET `/{id}/price-history` returns bounded history. The minimum stays within current, initial and retail price bounds as applicable.
- Published offers report `PUBLISHED`, `SOLD_OUT` or `EXPIRED` based on current stock and time. Sold-out offers can be restocked before expiry. Drafts and withdrawn offers stay outside the public archive as well as the live catalogue.

`PRICING_STRATEGY=dynamic` enables partner dynamic pricing; static stays the default server strategy and remains selectable per managed offer. Maximum stage factors at 25%, 50%, 75% and 90% of the pickup window are configured by `PRICING_MARKDOWN_QUARTER`, `PRICING_MARKDOWN_HALF`, `PRICING_MARKDOWN_THREE_QUARTERS` and `PRICING_MARKDOWN_FINAL_STAGE` in basis points. Values must be nondecreasing in 0–10000. Defaults preserve the existing formula. Confirmed reservation prices remain fixed across every price or strategy change.

### Fulfillment

- GET `/api/partner/restaurants/{restaurant}/reservations` returns paged reservations for that restaurant with the offer, `locationId`, quantity, unit price, pickup window, status and `noShowAt` when recorded. Optional `locationId` and `status` (`ACTIVE`, `PICKED_UP`, `CANCELLED`, `EXPIRED`, `NO_SHOW`) filter items and total before pagination. Set `pickupOrder=true` for oldest pickup starts first. The default is newest bookings first. Foreign locations return 404. It omits customer identifiers and pickup secrets.
- POST `/api/reservations/{id}/pickup-code` is available to the customer who owns the reservation, during the pickup window, for an active managed reservation. Returns `{"code":"…"}` with no-store. Issuing another code invalidates the previous one. The Next.js customer history uses this endpoint through its private gateway.
- POST `/api/partner/restaurants/{restaurant}/reservations/{id}/pickup` accepts the code shown by the customer. Confirmation shares the offer lock with cancellation and rotates the reservation to `PICKED_UP` exactly once. The code is an opaque, random 128-bit bearer secret; the database stores its SHA-256 digest. [OWASP single-use token guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)
- After the window, an uncollected managed reservation is displayed as `EXPIRED`. POST `/api/partner/restaurants/{restaurant}/reservations/{id}/no-show` records `NO_SHOW` explicitly and invalidates any code. Neither expiry nor no-show restores expired stock. The legacy admin pickup endpoint still serves legacy reservations; managed reservations go through code confirmation.
- Customer receipts add `requiresPickupCode` and `pickupInstructions` and expose the final status. Existing booking inputs, checkout idempotency, legacy offer and reservation identifiers, and the confirmed monetary snapshot retain their contracts.

### Partner analytics

Base path `/api/partner/restaurants/{restaurant}/analytics`. All four GET routes require a Bearer JWT and an OWNER or STAFF membership for that restaurant. Unknown restaurants, restaurants outside the caller's memberships, and unknown or foreign location IDs return 404. Invalid inputs return 400 Problem Details. Successful reports use `Cache-Control: no-store`.

| Route        | Response                                                                                                                                                                                           |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/summary`   | `{period, metrics}` for all matching reservations.                                                                                                                                                 |
| `/daily`     | `{period, items}`, with one `{date, metrics}` per day in ascending order. Days without reservations have zero metrics.                                                                             |
| `/offers`    | `PageResponse` of `{offerId, title, locationId, metrics}` for offers with matching reservations. Sort by fulfilled portions descending, fulfilled gross value descending, then offer ID ascending. |
| `/locations` | `PageResponse` of `{locationId, name, metrics}` for locations in scope, including locations with zero activity. Sort by location name, then ID. Names are current.                                 |

Supply `from` (inclusive) and `to` (exclusive) as ISO calendar dates (`YYYY-MM-DD`, years 0001–9999). The range spans 1–366 calendar days. Boundaries are local midnights in `Asia/Almaty`. For example, `?from=2027-01-01&to=2027-02-01` includes every January booking. An optional `locationId` UUID narrows every report to that location. `period` echoes `from`, `to`, `timeZone` and `locationId` (null when unfiltered). Paged routes accept `page` (0–100000, default 0) and `size` (1–100, default 20) and return `{items, page, size, totalElements}`; pages past the end have empty items and retain the total.

All metrics describe reservations **created** in the selected period on managed offers belonging to the restaurant. Current outcomes are attributed to each reservation's booking day, even when pickup or cancellation happened after `to`. Results for the same period can change as reservations resolve. Each request reads a consistent snapshot. Legacy offers with no restaurant assignment are outside the reports.

| Metric                   | Definition                                                                                                                                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `reservations`           | Count of qualifying bookings, one per reservation. All statuses count.                                                                                                                                                                           |
| `reservationsByStatus`   | Counts of `active`, `cancelled`, `pickedUp`, `expired` and `noShow`. An ACTIVE reservation becomes effectively expired at the pickup deadline. A partner's explicit no-show record moves it to `noShow`. Each reservation appears in one bucket. |
| `reservedPortions`       | Sum of booked quantities across all statuses. This measures booking activity and includes cancelled portions even if later rebooked.                                                                                                             |
| `fulfilledPortions`      | Sum of quantities on picked-up reservations.                                                                                                                                                                                                     |
| `fulfilledGrossValueKzt` | Sum of quantity × confirmed reservation unit price for picked-up reservations, in whole KZT. This measures fulfilled order value. Collected revenue and payment settlement are outside this report.                                              |
| `rates.pickup`           | Picked-up bookings ÷ pickup outcomes.                                                                                                                                                                                                            |
| `rates.cancellation`     | Cancelled bookings ÷ all qualifying bookings.                                                                                                                                                                                                    |
| `rates.noShow`           | Explicit no-show bookings ÷ pickup outcomes.                                                                                                                                                                                                     |

Pickup outcomes are picked-up + expired + explicit no-show bookings. Active and cancelled bookings are outside that denominator. Rates are fractions from 0 to 1 rounded to four decimal places, with zero for a zero denominator. Empty scopes have zero summary metrics, zero-filled daily points, an empty offer ranking and zero metrics for any locations in scope.

### Identity outages

The public catalogue starts independently of OIDC discovery. Identity discovery and key
retrieval have bounded connection and read timeouts. Protected endpoints return 503 if
verification is temporarily unavailable and keep invalid credentials at 401. The client can
retry an unavailable request without treating it as logout. [Spring Security JWT reference](https://docs.spring.io/spring-security/reference/6.5/servlet/oauth2/resource-server/jwt.html)

## Platform administration

See the [administration API and transaction policies](ADMINISTRATION.md) for the
OIDC workspace, directory filters, moderation, access suspension, and support.

### Оплата при получении

`POST /api/partner/restaurants/{restaurant}/reservations/{id}/payment` записывает
полученную сумму после выдачи по коду. Тело запроса содержит `requestId` (UUID),
`expectedRevision` (0 для первой записи), `amountKzt` (целое число от 0 до
3 000 000) и необязательное `reason`. Для исправления причина обязательна.
При повторе с тем же ключом, тем же сотрудником и теми же параметрами API
возвращает исходную запись. При устаревшей версии или других параметрах
повтора возвращается 409.

`GET` по тому же пути возвращает историю с пагинацией по убыванию версии.
`paidAmountKzt` в брони равен `null`, пока заведение не внесёт запись, и
может равняться нулю. Сумма брони использует неизменную подтверждённую цену.
В истории сохраняются автор, время и причина. В клиентский ответ входят сумма
и время последней записи. Уполномоченные сотрудники могут завершать учёт уже
выданных заказов у временно скрытого заведения.

### Сверка и закрытие дня

`GET /api/partner/restaurants/{restaurant}/closeouts/{day}` возвращает обзор
всех точек за дату выдачи в `Asia/Almaty`, отдельный список публикаций в
выбранную дату, исходы броней, две суммы и причины, мешающие закрытию.
Публикации без сохранённой даты остаются в учёте по дате выдачи.
Сумма бронирований включает все снимки цен этой группы, включая отменённые
брони. Полученная сумма включает только оплату, записанную заведением.

`PUT .../{day}/offers/{offer}/reconciliation` добавляет версию физического
учёта, когда выдача завершена. Тело содержит `expectedRevision` (0 для
первой сверки), `remaining`, `donated`, `discarded`, `other`, необязательные
`wasteGrams` и `otherNote`, а для исправления также `reason`. Порции в
`other` требуют объяснения. Расхождение сохраняется как наблюдение, но
блокирует закрытие. Ожидаемые порции к сверке равны текущей учётной ёмкости
минус выданные порции. Отмены, неявки и истёкшие брони сами по себе не
означают списание. Неизмеренный вес остаётся неизвестным.

`POST .../{day}/confirm` доступен владельцу и сотрудникам. Владелец
может повторно открыть день через `POST .../{day}/reopen` с причиной.
Оба запроса требуют `expectedRevision`. Подтверждение требует закрытых
окон, исходов всех броней, записей оплаты всех выдач и совпадения сверок
с учётной ёмкостью. Изменения после закрытия требуют повторного открытия.
События хранят автора, время, версию и причину. Запись и валидация
закрытия используют ту же блокировку заведения, что и выдача и операции
с остатками, поэтому параллельные подтверждения не создают дубликаты.

### Операционные показатели

`GET /api/partner/restaurants/{restaurant}/analytics/operations` принимает те
же `from`, `to` и `locationId`, что и остальные отчёты. Период относится
к дате выдачи предложения по времени Астаны. Ответ содержит общие
`metrics` и `cohorts` по режиму цены, сохранённому при публикации.

`sellThrough` — выданные порции, делённые на учётную ёмкость с учётом
корректировок. В расчёт входят только предложения с известной ёмкостью.
При нулевом знаменателе значение равно `null`. Сумма снимков цен включает
все брони группы. Фактически полученная сумма учитывает последние записи
оплаты выданных заказов. Суммы сопровождаются числом выдач и записей
оплаты. Остаток, передача, списание и прочее берутся из последних сверок.
Вес складывается только по измеренным списаниям. Число заполненных сверок,
число совпавших сверок и число измерений позволяют оценить полноту.

Исторические предложения без снимка режима цены попадают в `UNKNOWN`.
Последующая смена режима сохраняет исходную группу публикации.

## Данные покупателя

Маршруты под `/api/customer` используют bearer JWT и возвращают `no-store`.
В Next.js они доступны через шлюз `/api/auth/customer`. Владелец определяется
по действующей сессии. При приостановке аккаунта доступ блокируется.

| Метод     | Маршрут после `/api/customer` | Назначение                                                                     |
| --------- | ----------------------------- | ------------------------------------------------------------------------------ |
| GET       | `/profile`                    | Предпочтения и идентификаторы сохранённых предложений                          |
| POST      | `/preferences`                | Сохраняет `language`, `pickupReminders`, `newOfferNotifications`, `categories` |
| POST      | `/favorites`                  | Устанавливает принадлежность к избранному по `id` и `selected`                 |
| POST      | `/favorites/import`           | Принимает до 50 идентификаторов в `ids`, учитывает ранее удалённые             |
| GET       | `/following?page=0`           | Страница подписок с признаком доступности заведения                            |
| GET, POST | `/following/{uuid}`           | Читает или устанавливает состояние подписки, POST принимает `selected`         |
| GET       | `/recommendations`            | До шести доступных предложений по подпискам и любимым категориям               |
| GET       | `/notifications`              | Страница уведомлений, `nextBefore` и число непрочитанных                       |
| GET       | `/notifications/unread`       | Число непрочитанных для значка в навигации                                     |
| POST      | `/notifications/{id}/read`    | Устанавливает статус прочтения по `selected`                                   |
| POST      | `/notifications/read-all`     | Отмечает прочитанными уведомления до `through` включительно                    |

Импорт переносит опубликованные предложения, в том числе распроданные и
с истёкшим сроком. До 500 предложений можно сохранить в аккаунте.
Предпочитаемый язык хранится как `ru`, `kk` или `en`. Интерфейс пока русскоязычный.
Уведомления о новых предложениях требуют согласия покупателя и действующей
подписки. Публикации одного заведения объединяются в шестичасовых интервалах.

`GET /api/restaurants/{uuid}` возвращает название, страницы адресов и расписаний
(`locationPage`), доступных предложений (`page`) и до трёх фотографий,
предоставленных заведением. Маршрут доступен без входа и скрывает
приостановленные заведения. В ответах о предложениях и бронях `restaurantId`
указывает на эту страницу, если у предложения есть зарегистрированное заведение.

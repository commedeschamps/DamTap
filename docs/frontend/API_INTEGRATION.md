# API integration

Server Components call BACKEND_URL directly with `server-only` adapters. Browser
reads use `/api/v2/offers` through the existing Next rewrite. No loopback through
Next from Server Components, extra BFF, browser internal origin or invented token.
BACKEND_URL must be an HTTP(S) origin without credentials/path/query/fragment; it is
required for production build/typegen/start, defaults to loopback in development.
Only deployment configuration controls the origin; request inputs cannot change it.

GET `/api/v2/offers`: existing q/category/sort/page/size plus optional district
(exact), minPrice/maxPrice (integer KZT, inclusive), availableNow
(pickupStartsAt <= injected Clock), soon (ends within two hours), ids (CSV, at most 100,
ID up to 36 chars), includeUnavailable (archive). SQL applies all predicates before
pagination. `items/page/size/totalElements` stay compatible; `categoryCounts` adds
counts under the same filters with category removed, including `all`.
Default backend listing excludes expired/zero stock; details retain both. Legacy
GET `/api/offers` remains compatible but is not consumed by runtime frontend.
GET `/api/offers/{id}` supplies detail and metadata. API money is whole KZT.

Price drafts apply explicitly, never while typing or dragging. The two-thumb slider
uses `priceBounds` from the server, computed under other active predicates with price
removed. There is no arbitrary slider ceiling. An empty maximum uses the domain
ceiling 1000000 (the API's maximum valid offer price), meaning no budget restriction.
Invalid/reversed drafts are not applied. The mobile sheet stages all filter edits
until Apply. URL min/max/now retain the existing search and pagination contract.

Search uses backend literal substring semantics (up to
200 chars), not old Fuse aliases. Search history stays local; partial-page suggestions
are not presented as global suggestions. No blanket download of every API page.
Unsupported subcategories remain disabled, and their URL requests receive an explicit
unavailable state. The database has no subcategory field. Stored distance is retained
in transport/domain for compatibility but never shown as visitor-relative distance.
The map view remains unavailable and says so; nearby filtering works in the catalogue. Existing local asset
provenance is recorded in `features/offers/model/generated-images.json`; it labels
known generated files, not verification of a venue or its inventory.

Local favorites resolve through IDs before SQL paging. For more than 100 saved IDs,
the catalogue explicitly scopes results to the first 100; nothing is deleted. Archive
resolves separate groups of 100 without catalogue filters, includes unavailable rows,
and labels missing IDs only after a successful full group response. No fabricated
missing offers on transport failure. Server persistence is deferred to identity work.

`requestApi` supports GET/POST/PATCH/DELETE, query serialization, caller cancellation,
8s timeout per attempt, no-store/redirect:error, mandatory unknown→domain decoder.
GET network/timeout/502/503/504 failures retry once after 200ms. No 429 retry, no write
retry. ApiError preserves kind, status, RFC9457 body, request ID and Retry-After.
Customer message comes from a safe Russian status mapping, never arbitrary details.
Successful invalid JSON/schema are errors; HTTP failures are never converted to empty
inventory. Reservation receipt validation remains for compatibility, with no active
reservation control or simulated success. Credentials may be provided through request
headers in future work; none are manufactured or persisted now.

Freshness: all API reads bypass Next/fetch caches; routes are dynamic. Home/catalogue
issue one bounded read per active route every 60 seconds; hidden tabs do not poll and
visibility restoration revalidates. Filter changes abort superseded reads and ignore
late completion. Details revalidate the RSC route after 60 seconds while visible and
on focus/visibility if overdue. No per-card requests. API outages replace cards with
retry state; timestamps are never renewed. Counts are snapshots, not reservations.

PricingService supplies listing/detail prices through `effectivePrice`, as it does
for reservation quotes. Integrating main on 2026-12-10 adds its existing
DynamicMarkdownPricingStrategy and price audit history. `PRICING_STRATEGY=static`
remains the default; `dynamic` opts into the existing time/inventory strategy.
No pricing algorithm was introduced or changed by conflict resolution.
SQL price/discount ordering and minPrice/maxPrice predicates still use stored base prices;
this inherited limitation must be addressed before claiming effective-price budget
or ordering semantics under the dynamic strategy. Default static behavior is aligned.
Expired/sold-out details retain stored prices, without attempting a purchase quote.
Admin pricing updates retain locking and immutable price-history records.

V2 also includes `districts`: distinct districts across all currently active offers,
independent of the current result page or selected filters. District controls use
this authoritative vocabulary rather than inferring options from one loaded page.

## Nearby and visitor privacy

V5 adds nullable paired latitude/longitude to offers, with PostgreSQL range/pair
constraints. Existing rows stay null. Protected admin OfferInput accepts optional
validated venue coordinates. No sample venue coordinates are manufactured.

GET `/api/v2/offers?nearby=true&radiusKm=3&sort=distance` requires headers
`X-User-Latitude` and `X-User-Longitude`. Exact visitor coordinates never appear in
any request URL, returnTo link or storage. Headers are request-scoped; Spring's
existing no-store response policy is retained. Radius is restricted to 1/3/5 km.
Origin-less distance sorting is rejected by v2; legacy API behavior is retained.

The existing Criteria query applies spherical great-circle distance before SQL
counts, category facets and pagination. The acos input is clamped to [-1,1]. Rows
with unknown venue coordinates are excluded from nearby results. `userDistanceKm`
is populated only under a nearby request and is the only distance shown to visitors;
legacy distanceKm is never presented as visitor-relative. `withoutCoordinates`
counts excluded unknown-coordinate offers under the other selected filters.
`priceBounds` respects location and all non-price filters.

The browser requests one geolocation fix only after a user action. No watchPosition,
coordinate URL, localStorage or sessionStorage. Position is cleared on disable/reset,
browser navigation disabling nearby and component unmount. Async callbacks are
ignored after cancellation/unmount. Permission denial, timeout and unavailable API
are distinct states. URL stores only nearby/radius, and distance sort when selected.
A reload/shared nearby link shows a permission action and no global results until
the user explicitly supplies a fresh position. SSR fetches a regular initial page,
which is never presented as nearby while position is missing. The client then uses
the same bounded API with request headers, abort/freshness/error semantics unchanged.

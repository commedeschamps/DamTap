# API integration

Server Components call BACKEND_URL directly with `server-only` adapters. Browser
reads use `/api/v2/offers` through the existing Next rewrite. No loopback through
Next from Server Components, extra BFF, browser internal origin or invented token.
BACKEND_URL must be an HTTP(S) origin without credentials/path/query/fragment; it is
required for production build/typegen/start, defaults to loopback in development.
Only deployment configuration controls the origin; request inputs cannot change it.

GET `/api/v2/offers`: existing q/category/sort/page/size plus optional district
(exact), maxPrice (integer KZT), soon (ends within two hours), ids (CSV, at most 100,
ID up to 36 chars), includeUnavailable (archive). SQL applies all predicates before
pagination. `items/page/size/totalElements` stay compatible; `categoryCounts` adds
counts under the same filters with category removed, including `all`.
Default backend listing excludes expired/zero stock; details retain both. Legacy
GET `/api/offers` remains compatible but is not consumed by runtime frontend.
GET `/api/offers/{id}` supplies detail and metadata. API money is whole KZT.

UI budget slider's maximum position means **no limit** (maxPrice=1000000); intermediate
positions filter exact KZT. Search uses backend literal substring semantics (up to
200 chars), not old Fuse aliases. Search history stays local; partial-page suggestions
are not presented as global suggestions. No blanket download of every API page.
Unsupported subcategories remain disabled, and their URL requests receive an explicit
unavailable state. The database has no subcategory field. Stored distance is retained
in transport/domain for compatibility but never shown as visitor-relative distance.
Map UI explicitly explains missing verified coordinates. Existing local asset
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

PricingService now supplies active listing/detail prices, as it already did for
reservations. Current tree contains only StaticPricingStrategy; there is no
DynamicMarkdownPricingStrategy or configuration switch to enable. No algorithm or
global policy was added. SQL price/discount sorting/filtering currently uses stored
price and matches that static strategy. A future dynamic strategy must align SQL
filter/order and effective price before enabling it; do not enable an arbitrary
replacement and assume this contract remains correct. Expired/sold-out details show
last stored price because no purchasable quote exists.

V2 also includes `districts`: distinct districts across all currently active offers,
independent of the current result page or selected filters. District controls use
this authoritative vocabulary rather than inferring options from one loaded page.

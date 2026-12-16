# Frontend audit — 2026-12-09

Baseline: clean working tree on `chore/code-quality-infrastructure`.

Strengths: strict typed ESLint, local fonts and optimized images, shared offer clock,
URL filters (nuqs), resilient local favorites with undo/storage events, accessible
Radix/Vaul controls, Spring ownership/admin/rate/body/locking protections, SQL paging,
Maven static analysis and coverage gates.

Findings before implementation:

- Home, catalogue and details read `getSessionOfferSnapshot`, not HTTP. Metadata
  independently reads fixtures. Proxy cookie recreates browser-relative deadlines.
- `Offer` and sorting are coupled to fixture initialization. Client filtering of an
  eventual API page would produce incorrect counts/results.
- POST helper validates reservations but loses status/correlation and displays
  arbitrary backend detail. No reusable read decoder/cancellation policy.
- V2 supports search/category/sort/page/size only; district/budget/soon/favorites
  need SQL predicates before pagination. No backend subcategories or coordinates.
- Detail OfferPage is active; OfferDetails has no consumers and contains obsolete
  unauthenticated reservation UI.
- API returns stored price, while reservation quotes PricingService. Actual tree
  contains StaticPricingStrategy only: DynamicMarkdownPricingStrategy is absent.
  Adding a new algorithm is outside this phase.
- Map uses approximate demo positions; distance is stored demo information, not
  distance from the visitor. Never present it as verified geolocation.
- Responsive tests assume the 20-item renewable fixture and need controlled backend
  startup. Existing pure tests exercise useful search/time/favorites behavior.
- Shared Header/Footer are repeated; hash navigation and favorites active state need
  attention. Authentication and reservations must stay unavailable in this phase.

Migration risks: stale responses after rapid URL edits, server/client favorite
hydration, false archives from IDs missing on the current page, seeded inventory
being mistaken for verified stock, API outage being mistaken for an empty list.

Decision: preserve component/CSS composition, introduce feature domain/API modules,
validated same-origin browser and direct server reads, SQL-filtered bounded pages,
server facets, explicit outage states and bounded freshness. Preserve isolated
fixtures for regression tests, remove their runtime consumers. See ARCHITECTURE.md
and REPORT.md for the implemented result and evidence.

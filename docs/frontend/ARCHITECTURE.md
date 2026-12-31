# Frontend architecture

Public marketplace routes are `/`, `/offers`, `/offers/[id]`. Route modules orchestrate direct
Spring reads. Shared layout owns Header/Footer via ApplicationShell. Existing UI,
CSS tokens, brand assets, local fonts, Radix/Vaul/Motion controls are retained.

- `features/offers/model/offer.ts`: domain model, availability and pure sorting.
- `features/offers/api/decoder.ts`: validated transport DTO and domain mapper.
- `features/offers/api/server.ts`: server-only reads; React request memoization
  deduplicates detail/metadata, without sharing cached inventory between requests.
- `features/catalogue/model/filters.ts`: catalogue filter types.
- `features/catalogue/api`: bounded query serialization and abortable client reads.
- `features/favorites/useFavorites.ts`: browser persistence boundary, unchanged
  storage key and undo semantics; component facade preserves existing imports.
- `shared/api/client.ts`: decoder-required HTTP, structured errors and bounded retry.
- `shared/api/server.ts`: server-only trusted service-origin adapter.
- `shared/api/config.ts`: server/config-only environment validation, also used by
  Next rewrites. Never import it into browser code.
- `components`: shared visual components and design primitives.
- `lib`: existing pure presentation/search/time/storage helpers retained gradually.
- `tests/fixtures`: legacy prototype data/session utilities, isolated from runtime.

No state library, schema library or generated-code dependency was added. Existing
small manual decoders enforce the actual REST contract at the unknown JSON boundary.
No barrel mixes server and client exports. Backend does filtering/counting before
paging; clients never search/sort an individual catalogue page as a global dataset.
See [API integration](API_INTEGRATION.md) for request and response contracts.

## Data flow

```mermaid
flowchart LR
  DB[(PostgreSQL / dev H2)] --> SQL[SQL predicates and pagination]
  SQL --> Spring[Spring DTO + PricingService]
  Spring --> Server[server-only reads]
  Server --> Routes[Next routes and metadata]
  Routes --> UI[Existing DamTap components]
  URL[nuqs URL state] --> Query[Bounded query serializer]
  Favorites[Local favorite IDs] --> Query
  Query --> Browser[Abortable same-origin read]
  Browser --> Spring
  Spring --> Decode[Runtime decoder and mapper]
  Decode --> UI
```

Loading, failure and empty are distinct. Empty means a successful zero-result page.
Archive is independent of search/pagination and does not infer missing IDs from the
visible page. Timers use authoritative ISO deadlines in Asia/Almaty and a shared clock.
The client derives discounts/savings and availability, never prices or new deadlines.

Private surfaces use the Next.js server gateway and Spring authorization. See [account and OIDC](AUTH.md), [partner workspace](PARTNER.md) and [administration](ADMINISTRATION.md).

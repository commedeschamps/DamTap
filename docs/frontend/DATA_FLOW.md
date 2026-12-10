# Data flow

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

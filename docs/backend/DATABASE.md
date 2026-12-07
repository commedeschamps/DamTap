# Database

Production target: PostgreSQL 17, JDBC/HikariCP, Flyway; Hibernate `validate`. `postgres` profile enables these independently of `prod`. Default `dev` retains file H2 and `ddl-auto=update` solely for compatibility. Do not use dev for deployment. `test` uses disposable H2. PostgreSQL integration tests use actual PostgreSQL and validate the Flyway schema.

V1 creates offers, ordered allergens, reservations and partner applications. Checks protect quantities, whole-KZT prices, discount consistency and pickup windows. Foreign keys retain referenced offers; there is no cascade deleting orders. UUID reservation/application identifiers and string offer IDs preserve API contracts. Nullable customer/applicant/email keys permit explicit legacy imports; anonymous reservations remain unreadable through ownership queries.

Indexes cover available expiry/category/price, reservation customer quota aggregates, application chronology and normalized email lookup. SQL substring search remains a scan; no unmeasured throughput or latency gain is claimed. Hikari has 10 connections by default, 5s acquisition timeout; PostgreSQL sessions limit lock wait to 5s and statements to 15s. Read committed plus a pessimistic write lock on the offer serializes stock and per-customer quota. No competing optimistic version strategy is used.

## Fresh database

Provide DB_URL (`jdbc:postgresql://host:5432/database`), DB_USER and DB_PASSWORD, then run with `--spring.profiles.active=postgres`. Use `prod` for deployment (includes postgres and requires trusted OIDC configuration). Flyway creates a fresh schema, then Hibernate validates it. Production does not seed demo data. Do not combine postgres with dev/test. Keep credentials out of committed files, commands shared with others, logs and tickets.

## Existing data and rollback

No existing database was migrated. The checkout contained no backend/data directory; external installations are unknown. H2 stays functional. Never point Flyway at a populated unversioned schema and enable baseline-on-migrate: automatic baselining and Flyway clean are disabled.

For a real migration: stop writers, take a consistent backup, verify restore, export H2 with exact timestamps/UUIDs, inventory/price snapshots and ownership IDs, validate all new constraints and duplicates, import into a separate PostgreSQL database after applying migrations, then reconcile table counts, allergen order, totals, foreign keys and owner access. Preserve null legacy owners and do not fabricate identity or email verification. Rehearse this procedure and a restore before switching traffic. Retain the source until reconciliation and acceptance. No automated import has been implemented or tested against user data.

Migrations are forward-only. Never edit an applied migration or use repair to hide drift. Add a corrective version; destructive rollback requires a tested backup restore and reconciliation of writes since backup. Testcontainers creates disposable databases; the external integration-test path only accepts a database named `damtap_refactor_test`, which tests clear. Never use it with valuable data.

## ER diagram

```mermaid
erDiagram
  OFFERS ||--o{ OFFER_ALLERGENS : contains
  OFFERS ||--o{ RESERVATIONS : reserves
  OFFERS {
    varchar id PK
  }
  OFFER_ALLERGENS {
    varchar offer_id FK
    int allergen_order PK
  }
  RESERVATIONS {
    uuid id PK
    varchar offer_id FK
    varchar customer_id
    int unit_price
  }
  PARTNER_APPLICATIONS {
    uuid id PK
    varchar applicant_id UK
    varchar email_key UK
  }
```

Identity is external. Venue is currently display text, not a restaurant entity. Partner onboarding applications do not grant ownership or permissions.

V2 adds nullable initial marketplace price, minimum price and initial inventory. New offers record real initial values; their minimum equals their static initial price until a validated floor-setting workflow exists. Existing rows are not backfilled with invented history. For legacy rows, pricing uses the current price as a conservative floor and leaves initial price/inventory unknown. Price snapshots on reservations never change. A later pricing update must hold the same offer row lock and update current price/floor consistently with DB constraints.

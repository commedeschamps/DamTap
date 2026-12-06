# ADR 002 — PostgreSQL/Flyway alongside legacy H2

Status: accepted, 2026-12-06.

Decision: PostgreSQL is the production target; Flyway owns its schema and Hibernate validates. Keep local H2 update in dev to avoid silently adopting or replacing unknown existing databases. V1 defines integrity/indexes; V2 adds nullable price history metadata without invented backfill.

Alternatives: Hibernate update in production lacks reviewed version history and safe rollback planning; automatic Flyway baselining could bless an incompatible schema; destructive recreation loses data. Liquibase is viable but adds no current advantage over small reviewed SQL migrations. PostgreSQL tests run against PostgreSQL, not an H2 compatibility mode.

Consequences: dev lacks the PostgreSQL constraint/migration guarantees. Existing H2 imports require rehearsal and reconciliation; no automated user-data migration is claimed. Future downgrade is a restore/reconciliation operation, not automatic undo SQL.

Spring Boot's [database initialization guidance](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html) documents Flyway initialization and Hibernate validation choices.

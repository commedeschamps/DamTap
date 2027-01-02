# Static analysis configuration and findings

## Java

Spotless owns deterministic Google Java formatting, import ordering/removal, LF, whitespace and final newline for all production/test Java. It is the only Java formatter. Maven Enforcer validates Java 17/Maven [3.9.9,4), release dependencies, convergence and explicit lifecycle/plugin versions; no dependency convergence exceptions were necessary. Existing Spring Boot BOM/security overrides are preserved.

SpotBugs 4.10.5.0 runs Max effort / Low confidence threshold with FindSecBugs 1.14.0. All unsuppressed findings block verify; source-analysis failure also blocks. Reports: target/spotbugsXml.xml and spotbugsSarif.json. This covers null/equality/collection/concurrency/resource patterns and security detectors such as injection, weak cryptography, deserialization and input handling; a green report does not prove their absence at runtime.

`backend/config/pmd-ruleset.xml` curates correctness/best practices/design/performance/multithreading: broken null checks, object equality, closeable resources, empty catches, ineffective operations/conditions, return-from-finally, unused locals/private members, loop variable reassignment, JDBC ResultSet handling, stack preservation, collection emptiness, boolean simplification, unnecessary field scope, array/string-loop patterns, thread group/run/notification/singleton issues and measured complexity ceilings. Formatting/naming/JPA constructor/setter-style rules are not duplicated. PMD 7.17.0 is the pinned Maven PMD 3.28.0 engine. Missing/invalid rule definitions fail execution; no unresolved rule references remain.

PMD and CPD analyze production source. Tests contain intentional invalid fixtures and Spring/JUnit patterns; they remain formatted, compiled, executed and included in architecture-gate regression verification. CPD uses 150 tokens: the actual production code has zero blocks at this threshold; a larger controlled duplicate is rejected. Tests are not refactored into artificial abstractions just to reduce coincidental duplication. `pmd-review.xml` separately reports object creation in loops without a check goal; its sole current finding is intentional Offer allocation in DemoData.run. Main pmd.xml remains zero violations, cpd.xml zero duplicates; review output is target/pmd-review/pmd.xml.

## Verified findings and fixes

Initial SpotBugs/FindSecBugs run: 26 messages (1 high, 10 medium, 15 low). Four mutable-record messages identified genuine lack of defensive copying in OfferInput/OfferView; canonical constructors now copy/wrap lists. Input null collections/elements still reach Bean Validation and produce validation failures instead of being silently accepted. Tests mutate aliases/returned lists and exercise null/invalid offers.

Two constructor/finalizer messages in Spring profile guards were resolved by final classes with proxyBeanMethods=false (these configurations define no proxied Bean methods). DemoData now loads its resource using DemoData.class rather than a runtime proxy class. A subsequently introduced anonymous-inner-class advisory was fixed by a static named buffered input stream; body limits/stream semantics remain tested. The remaining 19 original messages are intentional framework or informational cases matched by the 12 narrow selectors below. No production logic is globally excluded.

## Current SpotBugs/FindSecBugs exceptions

All selectors live in `backend/config/spotbugs-exclude.xml`, name an exact class + method + bug pattern, were reviewed 2026-12-07 (reservation history pagination on 2026-12-17), and require re-review by **2027-01-15** or earlier when their prerequisites change. Review responsibility: backend code owner and PR reviewer. These are manually justified static-analysis exceptions, not patched dependencies; the date is a review obligation, not an automatic XML-filter expiry mechanism.

| Exact class / method                                                                       | Pattern                         | Technical justification and evidence                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| offer.Offer / constructor                                                                  | CT_CONSTRUCTOR_THROW            | JPA must keep entity proxyability; validation exceptions enforce invariants. No untrusted JVM subclass/finalizer loading. Invalid offer tests/DB constraints retained.                                             |
| reservation.Reservation / constructor                                                      | CT_CONSTRUCTOR_THROW            | Same JPA constraint; removing validation weakens confirmed-price/quantity protection.                                                                                                                              |
| reservation.Reservation / offer()                                                          | EI_EXPOSE_REP                   | Explicit internal managed relationship; copying breaks identity/locking. Controllers cannot depend on entities.                                                                                                    |
| reservation.Reservation / constructor                                                      | EI_EXPOSE_REP2                  | Stores managed Offer identity deliberately within the reservation transaction; public API uses DTOs.                                                                                                               |
| offer.OfferCatalogue / filters                                                             | IMPROPER_UNICODE                | Case mapping is literal search, not authorization; SQL parameters/wildcard escaping and Cyrillic search tests cover behavior.                                                                                      |
| partner.PartnerApplicationService / apply                                                  | IMPROPER_UNICODE                | Existing case-insensitive verified-email comparison; trusted JWT subject owns the application. Verified/mismatching-email and duplicate tests retained.                                                            |
| security.ApiRequestGuard / doFilterInternal                                                | SERVLET_HEADER                  | Header is intentionally untrusted input for constant-time admin credential verification. It is never accepted as identity; forwarded headers remain untrusted.                                                     |
| security.CustomerSecurity / disableCsrfForBearerAuthentication                             | SPRING_CSRF_PROTECTION_DISABLED | Stateless bearer/header-key authentication only, no cookie identity. Cookie-only request and untrusted role claims cannot grant access; signature/claim/ownership tests pass. Revisit before cookie auth.          |
| offer.OfferController / offers, offer, page, home, createOffer                             | SPRING_ENDPOINT                 | Informational endpoint inventory. The public read-only home selection accepts no user fields. DynamicPricingIntegrationTest verifies its bounds and prices.                                                        |
| partner.PartnerController / apply, partnerApplications, page                               | SPRING_ENDPOINT                 | Same inventory category; verified-email and admin tests cover these methods.                                                                                                                                       |
| reservation.ReservationController / reserve, reservation, list, page, cancel, markPickedUp | SPRING_ENDPOINT                 | Informational endpoint inventory. Reservation history requires a signed bearer token, scopes items and counts to its subject, caps page size, and returns no-store. API and security tests cover those properties. |
| shared.HealthController / health                                                           | SPRING_ENDPOINT                 | Intentional public legacy static health DTO; detailed management exposure remains disabled.                                                                                                                        |

No broad @SuppressWarnings or class-wide ordinary-source ignore was added. High-priority CSRF reporting is suppressed only for the named reviewed method, not all Spring security findings. Existing OIDC signature/issuer/audience/expiry/subject, admin key, owner filtering, request size/rate, lock/quota and immutable price mechanisms remain operational.

## Architecture and domain gates

Existing pragmatic coupling (JPA managed Offer across inventory/reservation, HTTP-aware shared errors, domain constructors accepting feature input records) is preserved. Nineteen ArchUnit rules check cycles, controller repository/entity/EntityManager/JDBC/Session isolation, repository ownership, exported offer access, partner/offer dependency directions, security implementation isolation, pricing HTTP/controller independence, shared feature independence, no floating-point pricing API/state, injected pricing time, constructor-only unit-price writes and existing Spring advisory prerequisites. Negative fixtures live outside production package discovery and assert real rule failures; reflection-only JPA hydration is not confused with public setters.

Behavioral tests/constraints still prove what static rules cannot: valid/inclusive minimum prices, deterministic fixed-Clock quotes, immutable confirmed server prices, invalid windows/quantities, expired/sold-out rejection, owner-only reads, atomic rollback and concurrent stock/quota bounds. No dynamic pricing algorithm is introduced.

## Frontend

ESLint flat config combines ESLint recommended, existing Next TypeScript/Core Web Vitals (React/Hooks/JSX-a11y), recommendedTypeChecked and explicit unsafe-assertion/Promise/unused rules. Type-aware projectService is scoped to actual TypeScript project source. Strict TypeScript is preserved; Next route type generation is explicit. Warnings fail even when no rule is an error. No frontend suppression was necessary.

Twelve initial/newly enabled diagnostics were addressed: Promise handler intent, removal of JSON.parse roundtrip for map marker inputs via typed Effect Event, Promise-returning rewrites without fake async, typed Select values/category parsing, safe DOM narrowing, runtime validation of stored scroll data and server reservation response decoding. The generic API helper now requires a decoder rather than asserting arbitrary T. Four API boundary tests reject malformed/negative/fractional/inconsistent receipts and preserve Problem Details/transport errors. UI layout, styles/assets and mock-only frontend product scope remain unchanged.

References: [SpotBugs Maven usage](https://spotbugs.github.io/spotbugs-maven-plugin/usage.html), [FindSecBugs Maven integration](https://github.com/find-sec-bugs/find-sec-bugs/wiki/Maven-configuration), [Maven PMD](https://maven.apache.org/plugins/maven-pmd-plugin/), [typed linting](https://typescript-eslint.io/getting-started/typed-linting/).

## Frontend integration — 2026-12-09

Type-aware ESLint scope now also includes `features/**/*.{ts,tsx}` and `shared/**/*.ts`.
No rule suppression or coverage threshold changes were introduced. Decoders and
structured HTTP failures are tested at external trust boundaries. Backend catalogue
predicates, page DTO and PricingService read integration pass the existing gates.

## Local agent runtime

ESLint excludes `.github/modernize/.runtime/agent-hooks/**`. GitHub Modernize installs its own scripts there and marks them ignored via a nested Git ignore file. The local hook `guardModernizeDelegation.mjs` raised four unused-variable warnings in the initial audit. No DamTap source or workflow belongs there. The zero-warning threshold and all project rules remain active. Prettier leaves the entire external runtime untouched.

## Restaurant marketplace

Exact-method `SPRING_ENDPOINT` inventory entries cover the new restaurant, partner offer,
fulfillment, administrator approval and customer pickup-code routes. The HTTP tests
in `PartnerMarketplaceTest` and its PostgreSQL suite check subject allowlisting,
cross-restaurant isolation, membership revocation and concurrent code redemption.
The architecture gate prevents business modules from depending on application or Spring
Security packages. Standard Java cryptography remains available for pickup-code handling.

The `SPRING_ENDPOINT` inventory exception for `analytics.AnalyticsController` covers
only `summary`, `daily`, `offers`, `locations`, `operations` and `exportOperations`.
PostgreSQL marketplace tests verify restaurant membership, foreign location rejection,
period bounds and `no-store` responses; `exportOperations` returns an anonymized
RFC 4180 CSV attachment with spreadsheet-formula neutralization.
The same review date and access-boundary re-review requirement apply.

## Java null-safety contracts

Use Spring Framework 6.2 `@Nullable` for optional request data, legacy fields
and deliberately absent query filters. Match Spring's `@NonNull` on servlet
filter overrides. Validate required JSON fields at the MVC boundary. Request
record constructors retain invalid collection entries so Bean Validation can
identify the field. Spring Data single-result queries model absence with
`Optional`, and collections and pages have empty representations.

The backend uses explicit annotations in its mixed MVC, JPA and service
packages. No package-level default is applied to unannotated external APIs or
test fixtures. JDT can still warn about non-null values crossing unannotated
JDK, Mockito, Hamcrest and Spring generic signatures. These conversions are
reviewed individually and remain visible. Maven compilation and the JDT null
analysis are separate checks.

[Spring Data JPA 3.5 null handling](https://docs.spring.io/spring-data/jpa/reference/3.5/repositories/null-handling.html)

The Sprint 2 `SPRING_ENDPOINT` inventory entries cover only the named
`AdministrationController` methods and `PartnerController.applicationStatus`.
`PartnerMarketplaceTest` and its PostgreSQL subclass exercise the OIDC allowlist,
owner-only application status, application access revocation, and audited
mutations. The marketplace browser test uses actual Bearer tokens and exercises
the Next origin check through Server Actions. Authentication and validation
remain enabled for each listed route.

The Sprint 3 `SPRING_ENDPOINT` inventory entries cover
`offer.OfferPhotoController` methods `upload`, `preview` and `publicPhoto`
and `offer.PartnerOfferController.replacePhoto`. Upload and replacement
require restaurant membership, validated image content and bounded request
size. `PartnerMarketplaceTest` covers cross-restaurant access, replacement,
suspension and publication visibility. Backend reviewers should recheck on
changes to media authorization or routing.

`reservation.FulfillmentController.payment` и `paymentHistory` добавлены
в точечное исключение `SPRING_ENDPOINT` для инвентаризации маршрутов.
Тесты `PartnerMarketplaceTest` и `PostgresMarketplaceIT` проверяют доступ
по заведению, повторы, сохранение исходной суммы и журнал исправлений.
Изменения маршрута или контроля доступа требуют повторного рассмотрения.

Для `operations.CloseoutController` список `SPRING_ENDPOINT` перечисляет
`day`, `confirm`, `reopen` и `reconcile`. Эти методы требуют OIDC.
`PartnerMarketplaceTest` и `PostgresMarketplaceIT` проверяют границы
заведения, роль владельца для открытия и конкурентное подтверждение.
Повторное рассмотрение требуется при изменении маршрутов и прав доступа.

`analytics.AnalyticsController.operations` входит в точечный список
`SPRING_ENDPOINT` для инвентаризации маршрутов. Период и точка проходят
те же проверки при запросе, что и существующие отчёты. `PostgresMarketplaceIT`
проверяет группы по снимку режима цены. Изменения прав доступа или маршрута
требуют повторного рассмотрения.

Для Sprint 4 точечные записи `SPRING_ENDPOINT` перечисляют методы
`customer.CustomerController` и `customer.PublicRestaurantController.restaurant`.
Первый маршрутный набор требует проверенной сессии и ограничивает операции
данными её владельца. Публичный маршрут возвращает сведения о действующем
заведении и доступные предложения. `PartnerMarketplaceTest` и
`PostgresMarketplaceIT` покрывают межаккаунтный доступ, приостановку и видимость
публикаций. Проверено 2027-01-01. Пересмотреть до 2027-01-15 или при изменении
маршрутов и правил доступа.

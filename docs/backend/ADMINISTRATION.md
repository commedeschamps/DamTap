# Platform administration

The platform workspace uses the OIDC subject allowlist configured by
`ADMIN_OIDC_SUBJECTS`. Spring checks authority at the application service boundary.
Next forwards a validated session's Bearer token from the server and checks the
request origin on mutations. Existing shared-key consumers keep their legacy
approval API. Legacy approval, offer creation, price updates, and unmanaged
pickup record the credential class `legacy-admin-key` in the audit log.

## API

Paths are prefixed with `/api`.

| Method | Path                                                     | Behavior                                                                                                       |
| ------ | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| GET    | `/administration/overview`                               | Counts, 14-day booking series, and latest events.                                                              |
| GET    | `/administration/directory/{section}`                    | Filtered, paginated results. Sections are `APPLICATIONS`, `RESTAURANTS`, `USERS`, `RESERVATIONS`, and `AUDIT`. |
| GET    | `/administration/directory/{section}/{id}`               | UUID detail, permitted fields, linked records, and recent history.                                             |
| GET    | `/partner-applications/me`                               | Application for the verified subject, including rejection reason. Returns 404 without an application.          |
| POST   | `/administration/partner-applications/{id}/approve`      | Creates the restaurant and owner under the application lock. Replay returns the existing restaurant.           |
| POST   | `/administration/partner-applications/{id}/reject`       | Final rejection of a pending application.                                                                      |
| POST   | `/administration/restaurants/{id}/suspend` or `/restore` | Controls public visibility and eligibility for new bookings.                                                   |
| POST   | `/administration/users/{id}/suspend` or `/restore`       | Controls application access for a registered DamTap subject.                                                   |
| POST   | `/administration/reservations/{id}/{operation}`          | Operations are `COMMENT`, `OPEN_DISPUTE`, and `RESOLVE_DISPUTE`.                                               |

Directory lists accept `page` (zero-based), `size` (1–100), literal substring
`q`, and `status` (action type for `AUDIT`). Reservation lists also accept
`restaurantId`, exact `customerId`, and offset datetimes `from` (inclusive)
and `to` (exclusive). Read projections intentionally enumerate reservation fields.
Successful commands return 204 except approval, which returns the restaurant.
Rejection, suspension, and support commands require `{"reason":"…"}` with 1–1000
characters. Invalid or redundant transitions return 409. Audit events use the
server-generated request ID and share the write transaction with the command.

## Policies and migration

- **Applications.** A pending application can be approved or rejected. Existing
  restaurants establish the approved state for older applications. Approval is
  idempotent. Rejection after approval and approval after rejection return 409.
- **Restaurants.** Suspension locks the restaurant row. Booking and merchant
  mutations acquire restaurant before offer. If booking commits first, DamTap
  honors it. If suspension commits first, new bookings fail before stock or price
  changes. Existing booking replays, pickup, cancellation and no-show follow the
  ordinary rules. Public details, catalogue, facets, home, and dynamic-price
  candidate selection exclude suspended restaurants. Restore reevaluates current
  stock and expiry and leaves snapshot prices intact. PostgreSQL integration tests
  exercise booking races and verify dynamic quote visibility, stock and the
  original snapshot across suspend and restore.
- **Access.** DamTap registers verified subjects on authenticated requests, and
  checks suspension on every bearer request, including requests with previously
  issued access tokens. Existing in-flight requests may finish. Account data
  reflects identities known to DamTap. Every allowlisted administrator is
  protected from local suspension, and platform roles are operated through
  configuration. Passwords and IdP lifecycle stay with the provider.
- **Support.** Status history is projected from existing lifecycle timestamps,
  including derived expiration for eligible managed bookings. Dispute state and
  comments are audited without changing the booking, payment, stock, or recorded
  price. A resolved dispute can be reopened. Write DTOs never take credentials.
  Operators should keep submitted notes free of secrets and unrelated personal data.
- **Database.** Flyway V12 adds suspension and rejection fields, backfills known
  subjects, and creates dispute and audit tables. An event-time index supports
  dashboard and journal reads, and a target/time index retrieves recent history.
  The time index on bookings supports period queries. Local H2 uses the mapped
  schema. PostgreSQL verification uses a disposable PostgreSQL 17 cluster.
- **Limits.** Detail pages include 50 recent administrative events. Restaurant
  detail previews 20 active offers and bookings. The full reservation list and
  audit journal remain paginated. The sprint has no external notification
  channel or independently retained append-only audit copy.

Administrative reports count actual records and quantities. The platform overview
does not publish a revenue metric while DamTap cannot confirm payments.

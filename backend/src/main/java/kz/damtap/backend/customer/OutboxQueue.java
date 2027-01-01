package kz.damtap.backend.customer;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import kz.damtap.backend.shared.CustomerActivity.Type;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
class OutboxQueue {
  private static final int MAX_ATTEMPTS = 5;
  private static final Duration LEASE = Duration.ofMinutes(2);

  private final JdbcTemplate jdbc;
  private final Clock clock;

  OutboxQueue(JdbcTemplate jdbc, Clock clock) {
    this.jdbc = jdbc;
    this.clock = clock;
  }

  record Claim(String key, UUID lease, int attempt) {}

  record Event(
      String key,
      Type type,
      @Nullable UUID reservation,
      @Nullable UUID restaurant,
      @Nullable String offer,
      Instant occurredAt,
      @Nullable UUID afterAccount) {}

  @Transactional
  Optional<Claim> claim() {
    Instant now = clock.instant();
    var ready =
        jdbc.query(
            """
        select event_key, attempts from customer_outbox
        where state = 'PENDING' and available_at <= ?
        order by available_at, event_key limit 1 for update skip locked
        """,
            (row, number) -> new Claim(row.getString(1), UUID.randomUUID(), row.getInt(2) + 1),
            Timestamp.from(now));
    if (ready.isEmpty()) return Optional.empty();

    var claim = ready.get(0);
    if (claim.attempt() > MAX_ATTEMPTS) {
      jdbc.update(
          "update customer_outbox set state = 'FAILED', lease = null where event_key = ?",
          claim.key());
      return Optional.empty();
    }
    jdbc.update(
        """
        update customer_outbox set attempts = ?, lease = ?, available_at = ? where event_key = ?
        """,
        claim.attempt(),
        claim.lease(),
        Timestamp.from(now.plus(LEASE)),
        claim.key());
    return Optional.of(claim);
  }

  Optional<Event> lock(Claim claim) {
    return jdbc
        .query(
            """
        select event_key, event_type, reservation_id, restaurant_id, offer_id, occurred_at, after_account
        from customer_outbox where event_key = ? and state = 'PENDING' and lease = ? for update
        """,
            (row, number) ->
                new Event(
                    row.getString(1),
                    Type.valueOf(row.getString(2)),
                    row.getObject(3, UUID.class),
                    row.getObject(4, UUID.class),
                    row.getString(5),
                    Objects.requireNonNull(row.getTimestamp(6)).toInstant(),
                    row.getObject(7, UUID.class)),
            claim.key(),
            claim.lease())
        .stream()
        .findFirst();
  }

  void finish(Event event, @Nullable UUID cursor) {
    if (cursor == null) {
      jdbc.update(
          "update customer_outbox set state = 'DONE', lease = null where event_key = ?",
          event.key());
    } else {
      jdbc.update(
          """
          update customer_outbox set attempts = 0, available_at = ?, lease = null, after_account = ?
          where event_key = ?
          """,
          Timestamp.from(clock.instant()),
          cursor,
          event.key());
    }
  }

  void retry(Claim claim) {
    Instant next = clock.instant().plusSeconds(15L << (claim.attempt() - 1));
    jdbc.update(
        """
        update customer_outbox set state = ?, lease = null, available_at = ?
        where event_key = ? and lease = ? and state = 'PENDING'
        """,
        claim.attempt() >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
        Timestamp.from(next),
        claim.key(),
        claim.lease());
  }
}

package kz.damtap.backend.customer;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import kz.damtap.backend.shared.CustomerActivity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(propagation = Propagation.MANDATORY)
class CustomerOutbox implements CustomerActivity {
  private final JdbcTemplate jdbc;

  CustomerOutbox(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  @Override
  public void reservation(Type type, UUID reservation, Instant occurredAt, Instant availableAt) {
    enqueue(type, reservation.toString(), reservation, null, null, occurredAt, availableAt);
  }

  @Override
  public void publication(UUID restaurant, String offer, Instant publishedAt) {
    enqueue(Type.NEW_OFFERS, offer, null, restaurant, offer, publishedAt, publishedAt);
  }

  private void enqueue(
      Type type,
      String source,
      @Nullable UUID reservation,
      @Nullable UUID restaurant,
      @Nullable String offer,
      Instant occurredAt,
      Instant availableAt) {
    // The publisher already holds the source offer lock, including reservation transitions.
    String key = type + "/" + source;
    jdbc.update(
        """
        insert into customer_outbox
          (event_key, event_type, reservation_id, restaurant_id, offer_id, occurred_at, available_at)
        select ?, ?, ?, ?, ?, ?, ?
        where not exists (select 1 from customer_outbox where event_key = ?)
        """,
        key,
        type.name(),
        reservation,
        restaurant,
        offer,
        Timestamp.from(occurredAt),
        Timestamp.from(availableAt),
        key);
  }
}

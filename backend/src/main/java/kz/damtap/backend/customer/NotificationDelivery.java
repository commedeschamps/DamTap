package kz.damtap.backend.customer;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import kz.damtap.backend.shared.CustomerActivity.Type;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class NotificationDelivery {
  private static final int FANOUT_BATCH = 100;
  private static final Duration OFFER_DIGEST = Duration.ofHours(6);

  private final JdbcTemplate jdbc;
  private final NamedParameterJdbcTemplate named;
  private final Clock clock;
  private final OutboxQueue queue;

  NotificationDelivery(JdbcTemplate jdbc, Clock clock, OutboxQueue queue) {
    this.jdbc = jdbc;
    this.named = new NamedParameterJdbcTemplate(jdbc);
    this.clock = clock;
    this.queue = queue;
  }

  @Transactional
  public void deliver(OutboxQueue.Claim claim) {
    queue
        .lock(claim)
        .ifPresent(
            event -> {
              UUID cursor = null;
              if (event.type() == Type.NEW_OFFERS) {
                cursor = publish(event);
              } else {
                reservation(event);
              }
              queue.finish(event, cursor);
            });
  }

  private void reservation(OutboxQueue.Event event) {
    var id = Objects.requireNonNull(event.reservation());
    if ((event.type() == Type.PICKUP_REMINDER || event.type() == Type.EXPIRED)
        && !lockBookingOffer(id)) {
      return;
    }
    var booking = booking(id);
    if (booking.isEmpty()) return;
    var value = booking.get();
    var now = clock.instant();
    if (!eligible(event.type(), value, now)) return;

    jdbc.update(
        """
        insert into customer_notifications
          (account_id, dedup_key, event_type, title, reservation_id, restaurant_id, pickup_deadline, created_at)
        select a.id, ?, ?, ?, ?, ?, ?, ?
        from platform_accounts a
        left join customer_preferences p on p.account_id = a.id
        where a.subject = ? and not a.suspended
          and (? = false or coalesce(p.pickup_reminders, true))
          and not exists (select 1 from customer_notifications n
                          where n.account_id = a.id and n.dedup_key = ?)
        """,
        event.key(),
        event.type().name(),
        value.title(),
        id,
        value.restaurant(),
        Timestamp.from(value.deadline()),
        Timestamp.from(now),
        value.customer(),
        event.type() == Type.PICKUP_REMINDER,
        event.key());
  }

  private boolean lockBookingOffer(UUID reservation) {
    record Source(String offer, @Nullable UUID restaurant) {}
    var sources =
        jdbc.query(
            """
        select o.id, o.restaurant_id from reservations r join offers o on o.id = r.offer_id
        where r.id = ?
        """,
            (row, number) -> new Source(row.getString(1), row.getObject(2, UUID.class)),
            reservation);
    if (sources.isEmpty()) return false;
    var source = sources.get(0);
    // Merchant writes take the restaurant lock before the offer lock.
    if (source.restaurant() != null) {
      jdbc.queryForList(
          "select id from restaurants where id = ? for update", UUID.class, source.restaurant());
    }
    return !jdbc.queryForList(
            "select id from offers where id = ? for update", String.class, source.offer())
        .isEmpty();
  }

  private static boolean eligible(Type type, Booking booking, Instant now) {
    return switch (type) {
      case PICKUP_REMINDER ->
          booking.active()
              && booking.restaurantActive()
              && !now.isBefore(booking.startsAt())
              && now.isBefore(booking.deadline());
      case EXPIRED -> (booking.active() || booking.noShow()) && !now.isBefore(booking.deadline());
      case CONFIRMED, CANCELLED, PICKED_UP, NEW_OFFERS -> true;
    };
  }

  private Optional<Booking> booking(UUID id) {
    return jdbc
        .query(
            """
        select r.customer_id, r.status, o.title, o.restaurant_id, o.pickup_starts_at, o.ends_at,
               coalesce(t.suspended, false) as suspended
        from reservations r join offers o on o.id = r.offer_id
        left join restaurants t on t.id = o.restaurant_id
        where r.id = ? and r.customer_id is not null
        """,
            (row, number) ->
                new Booking(
                    row.getString("customer_id"),
                    row.getString("title"),
                    row.getObject("restaurant_id", UUID.class),
                    "ACTIVE".equals(row.getString("status")),
                    "NO_SHOW".equals(row.getString("status")),
                    !row.getBoolean("suspended"),
                    Objects.requireNonNull(row.getTimestamp("pickup_starts_at")).toInstant(),
                    Objects.requireNonNull(row.getTimestamp("ends_at")).toInstant()),
            id)
        .stream()
        .findFirst();
  }

  private record Booking(
      String customer,
      String title,
      @Nullable UUID restaurant,
      boolean active,
      boolean noShow,
      boolean restaurantActive,
      Instant startsAt,
      Instant deadline) {}

  @Nullable
  private UUID publish(OutboxQueue.Event event) {
    UUID restaurant = Objects.requireNonNull(event.restaurant());
    var names =
        jdbc.queryForList(
            "select name from restaurants where id = ? and not suspended for update",
            String.class,
            restaurant);
    if (names.isEmpty()) return null;

    String offer = Objects.requireNonNull(event.offer());
    if (jdbc.queryForList("select id from offers where id = ? for update", String.class, offer)
        .isEmpty()) {
      return null;
    }
    Instant now = clock.instant();
    var live =
        jdbc.queryForList(
            """
        select id from offers where id = ? and restaurant_id = ?
        and publication_state = 'PUBLISHED' and quantity_left > 0 and ends_at > ?
        """,
            String.class,
            offer,
            restaurant,
            Timestamp.from(now));
    if (live.isEmpty()) return null;

    var followers =
        jdbc.queryForList(
            """
        select f.account_id from restaurant_followers f
        join platform_accounts a on a.id = f.account_id and not a.suspended
        join customer_preferences p on p.account_id = f.account_id and p.new_offer_notifications
        where f.restaurant_id = ? and f.followed_at <= ?
          and (cast(? as uuid) is null or f.account_id > ?)
        order by f.account_id limit ?
        """,
            UUID.class,
            restaurant,
            Timestamp.from(event.occurredAt()),
            event.afterAccount(),
            event.afterAccount(),
            FANOUT_BATCH);
    if (followers.isEmpty()) return null;

    long period = Math.floorDiv(event.occurredAt().getEpochSecond(), OFFER_DIGEST.toSeconds());
    String key = Type.NEW_OFFERS + "/" + restaurant + "/" + period;
    named.update(
        """
        insert into customer_notifications
          (account_id, dedup_key, event_type, title, restaurant_id, created_at)
        select a.id, :key, 'NEW_OFFERS', :title, :restaurant, :now
        from platform_accounts a
        join customer_preferences p on p.account_id = a.id and p.new_offer_notifications
        where a.id in (:followers) and not a.suspended
          and not exists (select 1 from customer_notifications n
                          where n.account_id = a.id and n.dedup_key = :key)
        """,
        Map.of(
            "key",
            key,
            "title",
            names.get(0),
            "restaurant",
            restaurant,
            "now",
            Timestamp.from(now),
            "followers",
            followers));
    return followers.size() == FANOUT_BATCH ? followers.get(followers.size() - 1) : null;
  }
}

package kz.damtap.backend.customer;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import kz.damtap.backend.shared.CustomerActivity.Type;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
class NotificationInbox {
  private final JdbcTemplate jdbc;
  private final CustomerAccounts accounts;
  private final Clock clock;

  NotificationInbox(JdbcTemplate jdbc, CustomerAccounts accounts, Clock clock) {
    this.jdbc = jdbc;
    this.accounts = accounts;
    this.clock = clock;
  }

  record Notice(
      String id,
      Type type,
      String title,
      @Nullable UUID reservationId,
      @Nullable UUID restaurantId,
      @Nullable Instant pickupDeadline,
      Instant createdAt,
      boolean read) {}

  record Page(List<Notice> items, @Nullable String nextBefore, long unread) {}

  record Unread(long unread) {}

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  Page page(String subject, long before, int size) {
    UUID account = accounts.find(subject);
    var items =
        jdbc.query(
            """
        select id, event_type, title, reservation_id, restaurant_id, pickup_deadline, created_at, read_at
        from customer_notifications where account_id = ? and id < ? order by id desc limit ?
        """,
            (row, number) -> {
              var deadline = row.getTimestamp("pickup_deadline");
              return new Notice(
                  Long.toString(row.getLong("id")),
                  Type.valueOf(row.getString("event_type")),
                  row.getString("title"),
                  row.getObject("reservation_id", UUID.class),
                  row.getObject("restaurant_id", UUID.class),
                  deadline == null ? null : deadline.toInstant(),
                  Objects.requireNonNull(row.getTimestamp("created_at")).toInstant(),
                  row.getTimestamp("read_at") != null);
            },
            account,
            before,
            size + 1);
    var page = List.copyOf(items.subList(0, Math.min(size, items.size())));
    return new Page(page, items.size() > size ? page.get(size - 1).id() : null, unread(account));
  }

  Unread unread(String subject) {
    return new Unread(unread(accounts.find(subject)));
  }

  @Transactional
  Unread setRead(String subject, long id, boolean read) {
    UUID account = accounts.lock(subject);
    jdbc.update(
        """
        update customer_notifications set read_at = ?
        where account_id = ? and id = ? and (read_at is null) = ?
        """,
        read ? Timestamp.from(clock.instant()) : null,
        account,
        id,
        read);
    return new Unread(unread(account));
  }

  @Transactional
  Unread markAll(String subject, long through) {
    UUID account = accounts.lock(subject);
    jdbc.update(
        """
        update customer_notifications set read_at = ?
        where account_id = ? and id <= ? and read_at is null
        """,
        Timestamp.from(clock.instant()),
        account,
        through);
    return new Unread(unread(account));
  }

  private long unread(UUID account) {
    return Objects.requireNonNull(
        jdbc.queryForObject(
            """
        select count(*) from customer_notifications where account_id = ? and read_at is null
        """,
            Long.class,
            account));
  }
}

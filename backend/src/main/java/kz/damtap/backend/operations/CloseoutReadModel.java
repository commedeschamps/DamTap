package kz.damtap.backend.operations;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import kz.damtap.backend.operations.OperationsModels.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Repository;

@Repository
class CloseoutReadModel {
  static final ZoneId ZONE = ZoneId.of("Asia/Almaty");

  private static final String PICKUP_DAY =
      """
      WITH day_offers AS (
        SELECT id, title, location_id, ends_at, allocated_portions, initial_quantity,
               quantity_left, publication_state
        FROM offers WHERE restaurant_id = :restaurant
          AND pickup_starts_at >= :start AND pickup_starts_at < :end
          AND publication_state IN ('PUBLISHED', 'WITHDRAWN')
      """;

  private static final String OUTCOMES =
      """
      ), outcomes AS (
        SELECT r.offer_id, r.quantity, r.unit_price, r.paid_amount_kzt,
               CASE WHEN r.status = 'ACTIVE' AND o.ends_at <= :now THEN 'EXPIRED'
                    ELSE CAST(r.status AS varchar) END AS outcome
        FROM reservations r JOIN day_offers o ON o.id = r.offer_id
      ), orders AS (
        SELECT offer_id,
               count(*) FILTER (WHERE outcome = 'ACTIVE') AS active,
               count(*) FILTER (WHERE outcome = 'CANCELLED') AS cancelled,
               count(*) FILTER (WHERE outcome = 'PICKED_UP') AS picked_up,
               count(*) FILTER (WHERE outcome = 'EXPIRED') AS expired,
               count(*) FILTER (WHERE outcome = 'NO_SHOW') AS no_show,
               sum(quantity) FILTER (WHERE outcome = 'PICKED_UP') AS fulfilled,
               sum(CAST(quantity AS bigint) * unit_price) AS snapshot,
               sum(paid_amount_kzt) AS recorded,
               count(*) FILTER (WHERE outcome = 'PICKED_UP' AND paid_amount_kzt IS NULL)
                   AS missing_payments
        FROM outcomes GROUP BY offer_id
      ), movements AS (
        SELECT m.offer_id, sum(m.delta) AS delta
        FROM offer_stock_movements m JOIN day_offers o ON o.id = m.offer_id
        GROUP BY m.offer_id
      )
      SELECT o.*, m.delta, orders.*, c.revision, c.remaining, c.donated, c.discarded, c.other,
             c.waste_grams, c.other_note, c.reason, c.recorded_at,
             (o.publication_state = 'PUBLISHED' AND o.ends_at > :now) AS open_window
      FROM day_offers o
      LEFT JOIN orders ON orders.offer_id = o.id
      LEFT JOIN movements m ON m.offer_id = o.id
      LEFT JOIN offer_reconciliations c ON c.offer_id = o.id AND c.revision = (
        SELECT max(history.revision) FROM offer_reconciliations history WHERE history.offer_id = o.id
      )
      ORDER BY o.ends_at, o.id
      """;

  private final JdbcClient jdbc;

  CloseoutReadModel(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  List<DayOffer> offers(UUID restaurant, LocalDate day, Instant now) {
    return jdbc.sql(PICKUP_DAY + OUTCOMES)
        .params(dayParams(restaurant, day))
        .param("now", now.atOffset(ZoneOffset.UTC))
        .query((row, index) -> offer(row))
        .list();
  }

  Optional<DayOffer> offer(UUID restaurant, LocalDate day, Instant now, String offerId) {
    return jdbc.sql(PICKUP_DAY + " AND id = :offerId\n" + OUTCOMES)
        .params(dayParams(restaurant, day))
        .param("now", now.atOffset(ZoneOffset.UTC))
        .param("offerId", offerId)
        .query((row, index) -> offer(row))
        .optional();
  }

  List<Publication> publications(UUID restaurant, LocalDate day) {
    return jdbc.sql(
            """
        SELECT id, title, location_id, published_at, pickup_starts_at, allocated_portions
        FROM offers WHERE restaurant_id = :restaurant AND published_at >= :start AND published_at < :end
        ORDER BY published_at, id
        """)
        .params(dayParams(restaurant, day))
        .query(
            (row, index) ->
                new Publication(
                    row.getString("id"),
                    row.getString("title"),
                    row.getObject("location_id", UUID.class),
                    time(row, "published_at"),
                    time(row, "pickup_starts_at"),
                    row.getInt("allocated_portions")))
        .list();
  }

  private static Map<String, Object> dayParams(UUID restaurant, LocalDate day) {
    return Map.of(
        "restaurant",
        restaurant,
        "start",
        day.atStartOfDay(ZONE).toOffsetDateTime(),
        "end",
        day.plusDays(1).atStartOfDay(ZONE).toOffsetDateTime());
  }

  private static DayOffer offer(ResultSet row) throws SQLException {
    var orders =
        new Orders(
            row.getLong("active"),
            row.getLong("cancelled"),
            row.getLong("picked_up"),
            row.getLong("expired"),
            row.getLong("no_show"),
            row.getLong("fulfilled"),
            row.getLong("snapshot"),
            row.getLong("recorded"),
            row.getLong("missing_payments"));
    return DayOffer.create(
        row.getString("id"),
        row.getString("title"),
        row.getObject("location_id", UUID.class),
        time(row, "ends_at"),
        row.getObject("allocated_portions", Integer.class),
        row.getObject("initial_quantity", Integer.class),
        row.getLong("delta"),
        row.getInt("quantity_left"),
        row.getBoolean("open_window"),
        orders,
        count(row));
  }

  @Nullable
  private static CountView count(ResultSet row) throws SQLException {
    int revision = row.getInt("revision");
    if (revision == 0) return null;
    return new CountView(
        revision,
        row.getInt("remaining"),
        row.getInt("donated"),
        row.getInt("discarded"),
        row.getInt("other"),
        row.getObject("waste_grams", Integer.class),
        row.getString("other_note"),
        row.getString("reason"),
        time(row, "recorded_at"));
  }

  private static Instant time(ResultSet row, String column) throws SQLException {
    return row.getObject(column, OffsetDateTime.class).toInstant();
  }
}

package kz.damtap.backend.analytics;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.ZoneOffset;
import java.util.List;
import kz.damtap.backend.analytics.AnalyticsModels.Query;
import kz.damtap.backend.analytics.OperationalAnalytics.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class OperationalAnalyticsRepository {
  private static final String OFFER_SCOPE =
      """
      WITH cohort AS (
        SELECT id, initial_quantity, published_pricing_mode FROM offers
        WHERE restaurant_id = :restaurant
          AND pickup_starts_at >= :start AND pickup_starts_at < :end
          AND publication_state IN ('PUBLISHED', 'WITHDRAWN')
      """;

  private static final String ROLLUP =
      """
      ), orders AS (
        SELECT r.offer_id,
               sum(r.quantity) FILTER (WHERE r.status = 'PICKED_UP') AS fulfilled,
               sum(CAST(r.quantity AS bigint) * r.unit_price) AS booked_value,
               sum(r.paid_amount_kzt) AS paid_value,
               count(*) FILTER (WHERE r.status = 'PICKED_UP') AS picked_up,
               count(r.paid_amount_kzt) AS paid_count
        FROM reservations r JOIN cohort o ON o.id = r.offer_id
        GROUP BY r.offer_id
      )
      SELECT coalesce(o.published_pricing_mode, 'UNKNOWN') AS strategy,
             count(*) AS offers, count(o.initial_quantity) AS known_capacity,
             sum(o.initial_quantity) AS capacity, sum(r.fulfilled) AS fulfilled,
             sum(r.fulfilled) FILTER (WHERE o.initial_quantity IS NOT NULL) AS comparable_fulfilled,
             sum(r.booked_value) AS booked_value, sum(r.paid_value) AS paid_value,
             sum(r.picked_up) AS picked_up, sum(r.paid_count) AS paid_count,
             count(c.id) AS counted,
             count(*) FILTER (WHERE c.remaining + c.donated + c.discarded + c.other
                 = o.initial_quantity - coalesce(r.fulfilled, 0)) AS balanced,
             sum(c.remaining) AS remaining, sum(c.donated) AS donated,
             sum(c.discarded) AS discarded, sum(c.other) AS other, sum(c.waste_grams) AS grams,
             count(*) FILTER (WHERE c.discarded > 0) AS discarded_offers,
             count(c.waste_grams) AS weighed
      FROM cohort o
      LEFT JOIN orders r ON r.offer_id = o.id
      LEFT JOIN offer_reconciliations c ON c.offer_id = o.id AND c.revision = (
        SELECT max(history.revision) FROM offer_reconciliations history WHERE history.offer_id = o.id
      )
      GROUP BY strategy ORDER BY strategy
      """;

  private final JdbcClient jdbc;

  OperationalAnalyticsRepository(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  List<Segment> segments(Query query) {
    var locationId = query.period().locationId();
    var filter = locationId == null ? "" : " AND location_id = :location";
    var statement =
        jdbc.sql(OFFER_SCOPE + filter + ROLLUP)
            .param("restaurant", query.restaurant())
            .param("start", query.startsAt().atOffset(ZoneOffset.UTC))
            .param("end", query.endsAt().atOffset(ZoneOffset.UTC));
    if (locationId != null) statement.param("location", locationId);
    return statement.query((row, index) -> segment(row)).list();
  }

  private static Segment segment(ResultSet row) throws SQLException {
    var inventory =
        new Inventory(
            row.getLong("offers"),
            row.getLong("known_capacity"),
            row.getLong("capacity"),
            row.getLong("fulfilled"),
            row.getLong("comparable_fulfilled"));
    var payments =
        new Payments(
            row.getLong("booked_value"),
            row.getLong("paid_value"),
            row.getLong("picked_up"),
            row.getLong("paid_count"));
    var food =
        new Food(
            row.getLong("counted"),
            row.getLong("balanced"),
            row.getLong("remaining"),
            row.getLong("donated"),
            row.getLong("discarded"),
            row.getLong("other"),
            row.getLong("grams"),
            row.getLong("discarded_offers"),
            row.getLong("weighed"));
    return new Segment(row.getString("strategy"), new Numbers(inventory, payments, food));
  }
}

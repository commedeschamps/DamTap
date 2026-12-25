package kz.damtap.backend.analytics;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import kz.damtap.backend.analytics.AnalyticsModels.*;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class AnalyticsRepository {
  private static final String COHORT =
      """
      with cohort as (
        select r.created_at, r.quantity, r.unit_price, o.id as offer_id, o.title, o.location_id,
               case when r.status = 'ACTIVE' and o.ends_at <= :now then 'EXPIRED'
                    else cast(r.status as varchar) end as outcome
        from offers o
        join reservations r on r.offer_id = o.id
        where o.restaurant_id = :restaurant
          and r.created_at >= :startsAt and r.created_at < :endsAt
      """;

  private static final String AGGREGATES =
      """
      count(outcome) as reservations,
      count(*) filter (where outcome = 'ACTIVE') as active,
      count(*) filter (where outcome = 'CANCELLED') as cancelled,
      count(*) filter (where outcome = 'PICKED_UP') as picked_up,
      count(*) filter (where outcome = 'EXPIRED') as expired,
      count(*) filter (where outcome = 'NO_SHOW') as no_show,
      coalesce(sum(quantity), 0) as reserved_portions,
      coalesce(sum(quantity) filter (where outcome = 'PICKED_UP'), 0) as fulfilled_portions,
      coalesce(sum(cast(quantity as bigint) * unit_price)
        filter (where outcome = 'PICKED_UP'), 0) as fulfilled_gross_value
      """;

  private static final String LOCATION_SCOPE =
      " from restaurant_locations l where l.restaurant_id = :restaurant";

  private static final String PAGE = " limit :size offset :offset";

  private final JdbcClient jdbc;

  AnalyticsRepository(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  Metrics summary(Query query) {
    return jdbc.sql(cohort(query) + "select " + AGGREGATES + "from cohort")
        .params(params(query))
        .query((row, index) -> metrics(row))
        .single();
  }

  List<DayView> daily(Query query) {
    String sql =
        cohort(query)
            + "select extract(year from created_at at time zone :zone) as booking_year, "
            + "extract(month from created_at at time zone :zone) as booking_month, "
            + "extract(day from created_at at time zone :zone) as booking_day, "
            + AGGREGATES
            + "from cohort group by booking_year, booking_month, booking_day";
    return jdbc.sql(sql)
        .params(params(query))
        .param("zone", query.period().timeZone())
        .query(
            (row, index) ->
                new DayView(
                    LocalDate.of(
                        row.getInt("booking_year"),
                        row.getInt("booking_month"),
                        row.getInt("booking_day")),
                    metrics(row)))
        .list();
  }

  PageResponse<RankedOfferView> offers(Query query, int page, int size) {
    String cohort = cohort(query);
    var params = params(query);
    long total =
        jdbc.sql(cohort + "select count(distinct offer_id) from cohort")
            .params(params)
            .query(Long.class)
            .single();
    String sql =
        cohort
            + "select offer_id, title, location_id, "
            + AGGREGATES
            + "from cohort group by offer_id, title, location_id "
            + "order by fulfilled_portions desc, fulfilled_gross_value desc, offer_id";
    var items =
        page(sql + PAGE, params, page, size)
            .query(
                (row, index) ->
                    new RankedOfferView(
                        row.getString("offer_id"),
                        row.getString("title"),
                        row.getObject("location_id", UUID.class),
                        metrics(row)))
            .list();
    return new PageResponse<>(items, page, size, total);
  }

  PageResponse<LocationBreakdownView> locations(Query query, int page, int size) {
    String scope = LOCATION_SCOPE + locationFilter(query, "l.id");
    var params = params(query);
    long total = jdbc.sql("select count(*)" + scope).params(params).query(Long.class).single();
    String sql =
        cohort(query)
            + ", location_page as (select l.id, l.name"
            + scope
            + " order by l.name, l.id"
            + PAGE
            + ") select l.id, l.name, "
            + AGGREGATES
            + "from location_page l left join cohort c on c.location_id = l.id "
            + "group by l.id, l.name order by l.name, l.id";
    var items =
        page(sql, params, page, size)
            .query(
                (row, index) ->
                    new LocationBreakdownView(
                        row.getObject("id", UUID.class), row.getString("name"), metrics(row)))
            .list();
    return new PageResponse<>(items, page, size, total);
  }

  private JdbcClient.StatementSpec page(
      String sql, Map<String, Object> params, int page, int size) {
    return jdbc.sql(sql).params(params).param("size", size).param("offset", (long) page * size);
  }

  private static String cohort(Query query) {
    return COHORT + locationFilter(query, "o.location_id") + ")\n";
  }

  private static String locationFilter(Query query, String column) {
    return query.period().locationId() == null ? "" : " and " + column + " = :locationId";
  }

  private static Map<String, Object> params(Query query) {
    var params = new HashMap<String, Object>();
    params.put("restaurant", query.restaurant());
    params.put("startsAt", query.startsAt().atOffset(ZoneOffset.UTC));
    params.put("endsAt", query.endsAt().atOffset(ZoneOffset.UTC));
    params.put("now", query.now().atOffset(ZoneOffset.UTC));
    var locationId = query.period().locationId();
    if (locationId != null) params.put("locationId", locationId);
    return params;
  }

  private static Metrics metrics(ResultSet row) throws SQLException {
    var statuses =
        new StatusCounts(
            row.getLong("active"),
            row.getLong("cancelled"),
            row.getLong("picked_up"),
            row.getLong("expired"),
            row.getLong("no_show"));
    return Metrics.of(
        row.getLong("reservations"),
        statuses,
        row.getLong("reserved_portions"),
        row.getLong("fulfilled_portions"),
        row.getLong("fulfilled_gross_value"));
  }
}

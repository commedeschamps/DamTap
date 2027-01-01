package kz.damtap.backend.administration;

import static kz.damtap.backend.shared.BusinessErrors.error;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;
import kz.damtap.backend.security.AdminAccess;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
class AdminDirectory {
  private static final String ACTIVE_OFFER =
      """
      (o.publication_state is null or o.publication_state = 'PUBLISHED')
       and o.quantity_left > 0 and o.ends_at > :now and coalesce(r.suspended, false) = false
      """;
  private static final String EVENTS =
      """
      select id, actor_id, action, target_type, target_id, occurred_at, reason,
             change_summary, correlation_id from administration_events
      """;

  enum Section {
    APPLICATIONS(
        """
        select a.id, a.venue, a.email, a.applicant_id, a.created_at, a.rejected_reason,
               r.id as restaurant_id,
               case when a.rejected_reason is not null then 'REJECTED'
                    when r.id is not null then 'APPROVED' else 'PENDING' end as status
        from partner_applications a left join restaurants r on r.application_id = a.id
        """,
        "venue, email",
        "created_at desc, id desc"),
    RESTAURANTS(
        """
        select id, name, application_id, case when suspended then 'SUSPENDED'
               else 'ACTIVE' end as status from restaurants
        """,
        "name",
        "name, id"),
    USERS(
        """
        select id, subject, created_at, case when suspended then 'SUSPENDED'
               else 'ACTIVE' end as status from platform_accounts
        """,
        "subject",
        "created_at desc, id desc"),
    RESERVATIONS(
        """
        select b.id, b.customer_id, b.offer_id, o.title, o.restaurant_id, b.quantity,
               b.unit_price, b.quantity * b.unit_price as confirmed_value_kzt,
               b.paid_amount_kzt, b.paid_recorded_at, b.created_at,
               b.cancelled_at, b.picked_up_at, b.no_show_at,
               case when b.status = 'ACTIVE' and o.restaurant_id is not null and o.ends_at <= :now
                    then o.ends_at end as expired_at,
               case when b.status = 'ACTIVE' and o.restaurant_id is not null and o.ends_at <= :now
                    then 'EXPIRED' else cast(b.status as varchar) end as status,
               coalesce(c.status, 'NONE') as dispute_status
        from reservations b join offers o on o.id = b.offer_id
        left join reservation_disputes c on c.reservation_id = b.id
        """,
        "cast(id as varchar)",
        "created_at desc, id desc"),
    AUDIT(EVENTS, "actor_id, target_id", "occurred_at desc, id desc");

    private final String sql;
    private final String search;
    private final String sort;

    Section(String sql, String search, String sort) {
      this.sql = sql;
      this.search = search;
      this.sort = sort;
    }
  }

  record Filter(
      String q,
      String status,
      @Nullable UUID restaurantId,
      String customerId,
      @Nullable OffsetDateTime from,
      @Nullable OffsetDateTime to,
      int page,
      int size) {}

  private final NamedParameterJdbcTemplate jdbc;
  private final AdminAccess admin;
  private final Clock clock;

  AdminDirectory(NamedParameterJdbcTemplate jdbc, AdminAccess admin, Clock clock) {
    this.jdbc = jdbc;
    this.admin = admin;
    this.clock = clock;
  }

  @Transactional(
      readOnly = true,
      isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
  public PageResponse<Map<String, Object>> page(String actor, Section section, Filter filter) {
    admin.requireSubject(actor);
    var args = parameters();
    var query = new StringBuilder(" from (").append(section.sql).append(") records where 1=1");
    if (!filter.q().isBlank()) {
      query.append(" and lower(concat(").append(section.search).append(", '')) like :q escape '!'");
      args.put(
          "q",
          "%"
              + filter
                  .q()
                  .strip()
                  .toLowerCase(Locale.ROOT)
                  .replace("!", "!!")
                  .replace("%", "!%")
                  .replace("_", "!_")
              + "%");
    }
    filterStatus(section, filter, query, args);
    if (section == Section.RESERVATIONS) filterReservations(filter, query, args);
    long total =
        Objects.requireNonNull(jdbc.queryForObject("select count(*)" + query, args, Long.class));
    args.put("limit", filter.size());
    args.put("offset", (long) filter.page() * filter.size());
    var rows =
        records(
            "select *" + query + " order by " + section.sort + " limit :limit offset :offset",
            args);
    if (section == Section.USERS) rows.forEach(this::withPlatformRole);
    return new PageResponse<>(rows, filter.page(), filter.size(), total);
  }

  private static void filterStatus(
      Section section, Filter filter, StringBuilder query, Map<String, Object> args) {
    if (!filter.status().isBlank()) {
      query.append(section == Section.AUDIT ? " and action = :status" : " and status = :status");
      args.put("status", filter.status());
    }
  }

  private static void filterReservations(
      Filter filter, StringBuilder query, Map<String, Object> args) {
    if (filter.restaurantId() != null) {
      query.append(" and restaurant_id = :restaurant");
      args.put("restaurant", filter.restaurantId());
    }
    if (!filter.customerId().isBlank()) {
      query.append(" and customer_id = :customer");
      args.put("customer", filter.customerId());
    }
    if (filter.from() != null) {
      query.append(" and created_at >= :from");
      args.put("from", filter.from());
    }
    if (filter.to() != null) {
      query.append(" and created_at < :to");
      args.put("to", filter.to());
    }
  }

  public Map<String, Object> detail(String actor, Section section, UUID id) {
    admin.requireSubject(actor);
    var args = parameters();
    args.put("id", id);
    var matches = records("select * from (" + section.sql + ") records where id = :id", args);
    if (matches.isEmpty()) throw error(HttpStatus.NOT_FOUND, "Запись не найдена.");
    var detail = matches.get(0);
    switch (section) {
      case APPLICATIONS -> detail.put("history", history("APPLICATION", id));
      case RESTAURANTS -> restaurantDetail(detail, args, id);
      case USERS -> userDetail(detail, args, id);
      case RESERVATIONS -> detail.put("history", history("RESERVATION", id));
      case AUDIT -> {}
    }
    return detail;
  }

  private void restaurantDetail(Map<String, Object> detail, Map<String, Object> args, UUID id) {
    detail.put(
        "members",
        records(
            """
        select subject, role from restaurant_members where restaurant_id = :id order by role, subject
        """,
            args));
    detail.put(
        "locations",
        records(
            """
        select name, district, address from restaurant_locations where restaurant_id = :id order by name, id
        """,
            args));
    detail.put(
        "active_offers",
        records(
            """
        select o.id, o.title, o.ends_at, o.quantity_left
        from offers o join restaurants r on r.id = o.restaurant_id
        where r.id = :id and
        """
                + ACTIVE_OFFER
                + " order by o.ends_at, o.id limit 20",
            args));
    detail.put(
        "active_reservations",
        records(
            "select id, title, quantity, created_at from ("
                + Section.RESERVATIONS.sql
                + ") bookings where restaurant_id = :id and status = 'ACTIVE'"
                + " order by created_at desc, id desc limit 20",
            args));
    detail.put("history", history("RESTAURANT", id));
  }

  private void userDetail(Map<String, Object> detail, Map<String, Object> args, UUID id) {
    withPlatformRole(detail);
    args.put("subject", detail.get("subject"));
    detail.put(
        "memberships",
        records(
            """
        select r.id, r.name, m.role from restaurant_members m join restaurants r on r.id = m.restaurant_id
        where m.subject = :subject order by r.name, r.id
        """,
            args));
    detail.put("history", history("USER", id));
  }

  private void withPlatformRole(Map<String, Object> row) {
    row.put("role", admin.isAdministrator((String) row.get("subject")) ? "ADMIN" : "CUSTOMER");
  }

  private List<Map<String, Object>> history(String type, UUID id) {
    return records(
        EVENTS
            + """
        where target_type = :type and target_id = :target order by occurred_at desc, id desc limit 50
        """,
        Map.of("type", type, "target", id.toString()));
  }

  @Transactional(
      readOnly = true,
      isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
  public Map<String, Object> overview(String actor) {
    admin.requireSubject(actor);
    var args = parameters();
    var metrics =
        records(
                """
        select (select count(*) from platform_accounts) as users,
               (select count(*) from restaurants where not suspended) as restaurants,
               (select count(*) from partner_applications a where a.rejected_reason is null and not exists
                   (select 1 from restaurants r where r.application_id = a.id)) as applications,
               (select count(*) from offers o left join restaurants r on r.id = o.restaurant_id where
        """
                    + ACTIVE_OFFER
                    + """
               ) as offers,
               coalesce(sum(case when status = 'ACTIVE' then quantity else 0 end), 0) as reserved,
               coalesce(sum(case when status = 'PICKED_UP' then quantity else 0 end), 0) as picked_up,
               count(case when status = 'CANCELLED' then 1 end) as cancelled,
               count(case when status = 'EXPIRED' then 1 end) as expired,
               count(case when status = 'NO_SHOW' then 1 end) as no_show
        from (
        """
                    + Section.RESERVATIONS.sql
                    + ") bookings",
                args)
            .get(0);
    var almaty = java.time.ZoneId.of("Asia/Almaty");
    var today = clock.instant().atZone(almaty).toLocalDate();
    args.put("start", today.minusDays(13).atStartOfDay(almaty).toOffsetDateTime());
    var daily =
        records(
                """
        select extract(year from created_at at time zone 'Asia/Almaty') as booking_year,
               extract(month from created_at at time zone 'Asia/Almaty') as booking_month,
               extract(day from created_at at time zone 'Asia/Almaty') as booking_day,
               count(*) as count
        from reservations where created_at >= :start and created_at <= :now
        group by booking_year, booking_month, booking_day
        order by booking_year, booking_month, booking_day
        """,
                args)
            .stream()
            .map(AdminDirectory::bookingDay)
            .toList();
    return Map.of(
        "metrics",
        metrics,
        "daily",
        daily,
        "today",
        today,
        "events",
        records(EVENTS + " order by occurred_at desc, id desc limit 8", args));
  }

  record BookingDay(java.time.LocalDate day, long count) {}

  private static BookingDay bookingDay(Map<String, Object> row) {
    return new BookingDay(
        java.time.LocalDate.of(
            ((Number) row.get("booking_year")).intValue(),
            ((Number) row.get("booking_month")).intValue(),
            ((Number) row.get("booking_day")).intValue()),
        ((Number) row.get("count")).longValue());
  }

  private List<Map<String, Object>> records(String sql, Map<String, ?> args) {
    return jdbc.query(
        sql,
        args,
        (result, index) -> {
          Map<String, Object> row = new LinkedHashMap<>();
          var metadata = result.getMetaData();
          for (int column = 1; column <= metadata.getColumnCount(); column++) {
            row.put(
                metadata.getColumnLabel(column).toLowerCase(Locale.ROOT), result.getObject(column));
          }
          return row;
        });
  }

  private Map<String, Object> parameters() {
    Map<String, Object> args = new HashMap<>();
    args.put("now", clock.instant().atOffset(ZoneOffset.UTC));
    return args;
  }
}

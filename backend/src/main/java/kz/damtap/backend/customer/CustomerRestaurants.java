package kz.damtap.backend.customer;

import static kz.damtap.backend.shared.BusinessErrors.error;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import kz.damtap.backend.offer.OfferModels.OfferView;
import kz.damtap.backend.offer.OfferService;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
class CustomerRestaurants {
  private final JdbcTemplate jdbc;
  private final CustomerAccounts accounts;
  private final CustomerProfile profile;
  private final OfferService offers;
  private final Clock clock;

  CustomerRestaurants(
      JdbcTemplate jdbc,
      CustomerAccounts accounts,
      CustomerProfile profile,
      OfferService offers,
      Clock clock) {
    this.jdbc = jdbc;
    this.accounts = accounts;
    this.profile = profile;
    this.offers = offers;
    this.clock = clock;
  }

  record Restaurant(UUID id, String name, boolean available) {}

  record Following(boolean following) {}

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  PageResponse<Restaurant> followed(String subject, int page, int size) {
    UUID account = accounts.find(subject);
    var items =
        jdbc.query(
            """
        select r.id, r.name, not r.suspended as available
        from restaurant_followers f join restaurants r on r.id = f.restaurant_id
        where f.account_id = ?
        order by f.followed_at desc, f.restaurant_id limit ? offset ?
        """,
            (row, number) ->
                new Restaurant(
                    row.getObject("id", UUID.class),
                    row.getString("name"),
                    row.getBoolean("available")),
            account,
            size,
            (long) page * size);
    long total =
        Objects.requireNonNull(
            jdbc.queryForObject(
                """
        select count(*) from restaurant_followers where account_id = ?
        """,
                Long.class,
                account));
    return new PageResponse<>(items, page, size, total);
  }

  Following following(String subject, UUID restaurant) {
    return new Following(hasFollower(accounts.find(subject), restaurant));
  }

  private boolean hasFollower(UUID account, UUID restaurant) {
    return !jdbc.queryForList(
            """
        select account_id from restaurant_followers where restaurant_id = ? and account_id = ?
        """,
            UUID.class,
            restaurant,
            account)
        .isEmpty();
  }

  @Transactional
  Following setFollowing(String subject, UUID restaurant, boolean following) {
    // Fanout and follow mutations lock the same restaurant first.
    var states =
        jdbc.queryForList(
            "select suspended from restaurants where id = ? for update", Boolean.class, restaurant);
    UUID account = accounts.lock(subject);
    if (!following) {
      jdbc.update(
          "delete from restaurant_followers where restaurant_id = ? and account_id = ?",
          restaurant,
          account);
    } else {
      if (states.isEmpty() || Boolean.TRUE.equals(states.get(0))) {
        throw error(HttpStatus.NOT_FOUND, "Заведение недоступно.");
      }
      if (!hasFollower(account, restaurant)) {
        jdbc.update(
            """
            insert into restaurant_followers (restaurant_id, account_id, followed_at) values (?, ?, ?)
            """,
            restaurant,
            account,
            Timestamp.from(clock.instant()));
      }
    }
    return new Following(following);
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  List<OfferView> recommended(String subject) {
    UUID account = accounts.find(subject);
    String categories = "," + String.join(",", profile.preferences(account).categories()) + ",";
    var ids =
        jdbc.queryForList(
            """
        select o.id from offers o
        left join restaurants r on r.id = o.restaurant_id
        left join restaurant_followers f on f.restaurant_id = r.id and f.account_id = ?
        where (o.publication_state is null or o.publication_state = 'PUBLISHED')
          and (o.restaurant_id is null or not r.suspended)
          and o.quantity_left > 0 and o.ends_at > ?
          and (f.account_id is not null or position(',' || o.category || ',' in ?) > 0)
        order by case when f.account_id is not null then 2 else 0 end
          + case when position(',' || o.category || ',' in ?) > 0 then 1 else 0 end desc,
          o.ends_at, o.id limit 6
        """,
            String.class,
            account,
            Timestamp.from(clock.instant()),
            categories,
            categories);
    return offers.currentSelection(ids);
  }
}

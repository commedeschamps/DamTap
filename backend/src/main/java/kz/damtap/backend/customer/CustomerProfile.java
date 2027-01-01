package kz.damtap.backend.customer;

import static kz.damtap.backend.customer.CustomerModels.*;
import static kz.damtap.backend.shared.BusinessErrors.error;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
class CustomerProfile {
  private static final int MAX_FAVORITES = 500;

  private final JdbcTemplate jdbc;
  private final NamedParameterJdbcTemplate namedJdbc;
  private final CustomerAccounts accounts;
  private final Clock clock;

  CustomerProfile(JdbcTemplate jdbc, CustomerAccounts accounts, Clock clock) {
    this.jdbc = jdbc;
    this.namedJdbc = new NamedParameterJdbcTemplate(jdbc);
    this.accounts = accounts;
    this.clock = clock;
  }

  Profile profile(String subject) {
    UUID id = accounts.find(subject);
    return new Profile(preferences(id), favorites(id));
  }

  private Preferences preferences(UUID account) {
    return jdbc
        .query(
            """
        select language, pickup_reminders, new_offer_notifications, preferred_categories
        from customer_preferences where account_id = ?
        """,
            (row, number) -> {
              String categories = row.getString("preferred_categories");
              return new Preferences(
                  row.getString("language"),
                  row.getBoolean("pickup_reminders"),
                  row.getBoolean("new_offer_notifications"),
                  categories.isEmpty()
                      ? Set.of()
                      : Set.copyOf(Arrays.asList(categories.split(","))));
            },
            account)
        .stream()
        .findFirst()
        .orElseGet(Preferences::defaults);
  }

  @Transactional
  Preferences savePreferences(String subject, Preferences input) {
    UUID account = accounts.lock(subject);
    String categories = String.join(",", input.categories().stream().sorted().toList());
    int updated =
        jdbc.update(
            """
        update customer_preferences
        set language = ?, pickup_reminders = ?, new_offer_notifications = ?, preferred_categories = ?
        where account_id = ?
        """,
            input.language(),
            input.pickupReminders(),
            input.newOfferNotifications(),
            categories,
            account);
    if (updated == 0) {
      jdbc.update(
          """
          insert into customer_preferences
            (language, pickup_reminders, new_offer_notifications, preferred_categories, account_id)
          values (?, ?, ?, ?, ?)
          """,
          input.language(),
          input.pickupReminders(),
          input.newOfferNotifications(),
          categories,
          account);
    }
    return input;
  }

  private List<String> favorites(UUID account) {
    return jdbc.queryForList(
        """
        select offer_id from customer_favorites where account_id = ? and selected
        order by changed_at desc, offer_id limit 500
        """,
        String.class,
        account);
  }

  private List<String> publicIds(List<String> ids) {
    if (ids.isEmpty()) return List.of();
    return namedJdbc.queryForList(
        """
        select o.id from offers o left join restaurants r on r.id = o.restaurant_id
        where o.id in (:ids) and (o.publication_state is null or o.publication_state = 'PUBLISHED')
          and (o.restaurant_id is null or not r.suspended)
        order by o.id
        """,
        Map.of("ids", ids),
        String.class);
  }

  @Transactional
  List<String> setFavorite(String subject, Favorite input) {
    UUID account = accounts.lock(subject);
    var selected = favorites(account);
    if (input.selected()) {
      if (selected.contains(input.id())) return selected;
      if (publicIds(List.of(input.id())).isEmpty()) {
        throw error(HttpStatus.NOT_FOUND, "Предложение недоступно.");
      }
      requireCapacity(selected.size(), 1);
    }
    int updated =
        jdbc.update(
            """
        update customer_favorites set selected = ?, changed_at = ?
        where account_id = ? and offer_id = ? and selected <> ?
        """,
            input.selected(),
            Timestamp.from(clock.instant()),
            account,
            input.id(),
            input.selected());
    if (updated == 0
        && (input.selected()
            || (!hasMembership(account, input.id())
                && !publicIds(List.of(input.id())).isEmpty()))) {
      insertFavorite(account, input.id(), input.selected());
    }
    return favorites(account);
  }

  @Transactional
  List<String> importFavorites(String subject, FavoriteImport input) {
    UUID account = accounts.lock(subject);
    var selected = favorites(account);
    if (input.ids().isEmpty()) return selected;
    var known =
        Set.copyOf(
            namedJdbc.queryForList(
                """
        select offer_id from customer_favorites where account_id = :account and offer_id in (:ids)
        """,
                Map.of("account", account, "ids", input.ids()),
                String.class));
    var additions = publicIds(input.ids()).stream().filter(id -> !known.contains(id)).toList();
    requireCapacity(selected.size(), additions.size());
    for (String id : additions) insertFavorite(account, id, true);
    return favorites(account);
  }

  private static void requireCapacity(int saved, int additions) {
    if (saved + additions > MAX_FAVORITES) {
      throw error(HttpStatus.CONFLICT, "В избранном можно сохранить до 500 предложений.");
    }
  }

  private boolean hasMembership(UUID account, String id) {
    return !jdbc.queryForList(
            "select offer_id from customer_favorites where account_id = ? and offer_id = ?",
            String.class,
            account,
            id)
        .isEmpty();
  }

  private void insertFavorite(UUID account, String id, boolean selected) {
    jdbc.update(
        """
        insert into customer_favorites (account_id, offer_id, selected, changed_at)
        values (?, ?, ?, ?)
        """,
        account,
        id,
        selected,
        Timestamp.from(clock.instant()));
  }
}

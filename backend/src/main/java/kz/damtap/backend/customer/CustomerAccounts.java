package kz.damtap.backend.customer;

import static kz.damtap.backend.shared.BusinessErrors.error;

import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class CustomerAccounts {
  private final JdbcTemplate jdbc;

  CustomerAccounts(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  UUID find(String subject) {
    return account(subject, false);
  }

  UUID lock(String subject) {
    return account(subject, true);
  }

  private UUID account(String subject, boolean lock) {
    var ids =
        jdbc.queryForList(
            "select id from platform_accounts where subject = ? and not suspended"
                + (lock ? " for update" : ""),
            UUID.class,
            subject);
    if (ids.isEmpty()) throw error(HttpStatus.FORBIDDEN, "Доступ к аккаунту закрыт.");
    return ids.get(0);
  }
}

package kz.damtap.backend.customer;

import static kz.damtap.backend.shared.BusinessErrors.error;

import java.util.List;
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
    return requireActive(
        jdbc.queryForList(
            "select id from platform_accounts where subject = ? and not suspended",
            UUID.class,
            subject));
  }

  UUID lock(String subject) {
    return requireActive(
        jdbc.queryForList(
            "select id from platform_accounts where subject = ? and not suspended for update",
            UUID.class,
            subject));
  }

  private static UUID requireActive(List<UUID> ids) {
    if (ids.isEmpty()) throw error(HttpStatus.FORBIDDEN, "Доступ к аккаунту закрыт.");
    return ids.get(0);
  }
}

package kz.damtap.backend.security;

import static kz.damtap.backend.shared.BusinessErrors.error;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.UUID;
import kz.damtap.backend.shared.audit.AuditLog;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PlatformAccess {
  private final JdbcTemplate jdbc;
  private final EntityManager entities;
  private final AdminAccess admin;
  private final AuditLog audit;
  private final Clock clock;

  PlatformAccess(
      JdbcTemplate jdbc, EntityManager entities, AdminAccess admin, AuditLog audit, Clock clock) {
    this.jdbc = jdbc;
    this.entities = entities;
    this.admin = admin;
    this.audit = audit;
    this.clock = clock;
  }

  boolean allows(@Nullable String subject) {
    if (subject == null || subject.isBlank() || subject.length() > 200) return false;
    var state =
        jdbc.queryForList(
            "select suspended from platform_accounts where subject = ?", Boolean.class, subject);
    if (!state.isEmpty()) return !Boolean.TRUE.equals(state.get(0));
    try {
      jdbc.update(
          "insert into platform_accounts (id, subject, created_at, suspended) values (?, ?, ?, false)",
          UUID.randomUUID(),
          subject,
          Timestamp.from(clock.instant()));
    } catch (DuplicateKeyException race) {
      return Boolean.FALSE.equals(
          jdbc.queryForObject(
              "select suspended from platform_accounts where subject = ?", Boolean.class, subject));
    }
    return true;
  }

  @Transactional
  public void change(String actor, UUID id, boolean suspend, @Nullable String reason) {
    admin.requireSubject(actor);
    var account = entities.find(PlatformAccount.class, id, LockModeType.PESSIMISTIC_WRITE);
    if (account == null) throw error(HttpStatus.NOT_FOUND, "Аккаунт не найден.");
    if (admin.isAdministrator(account.subject) || account.suspended == suspend) {
      throw error(HttpStatus.CONFLICT, "Изменение доступа недоступно.");
    }
    account.suspended = suspend;
    audit.record(
        actor,
        suspend ? "SUSPEND" : "RESTORE",
        "USER",
        id.toString(),
        reason,
        suspend ? "ACTIVE → SUSPENDED" : "SUSPENDED → ACTIVE");
  }
}

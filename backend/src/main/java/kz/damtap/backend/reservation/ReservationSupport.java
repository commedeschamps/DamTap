package kz.damtap.backend.reservation;

import static kz.damtap.backend.shared.BusinessErrors.error;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import java.util.UUID;
import kz.damtap.backend.shared.AdministrationAccess;
import kz.damtap.backend.shared.audit.AuditLog;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReservationSupport {
  public enum Operation {
    COMMENT,
    OPEN_DISPUTE,
    RESOLVE_DISPUTE
  }

  private final EntityManager entities;
  private final AdministrationAccess admin;
  private final AuditLog audit;

  ReservationSupport(EntityManager entities, AdministrationAccess admin, AuditLog audit) {
    this.entities = entities;
    this.admin = admin;
    this.audit = audit;
  }

  @Transactional
  public void record(String actor, UUID id, Operation operation, String note) {
    admin.requireSubject(actor);
    if (entities.find(Reservation.class, id, LockModeType.PESSIMISTIC_WRITE) == null) {
      throw error(HttpStatus.NOT_FOUND, "Бронь не найдена.");
    }
    var dispute = entities.find(ReservationDispute.class, id);
    String summary =
        switch (operation) {
          case COMMENT -> "Комментарий поддержки";
          case OPEN_DISPUTE -> {
            if (dispute == null) entities.persist(new ReservationDispute(id));
            else {
              if ("OPEN".equals(dispute.status)) throw invalidTransition();
              dispute.status = "OPEN";
            }
            yield "OPEN";
          }
          case RESOLVE_DISPUTE -> {
            if (dispute == null || !"OPEN".equals(dispute.status)) throw invalidTransition();
            dispute.status = "RESOLVED";
            yield "OPEN → RESOLVED";
          }
        };
    audit.record(actor, operation.name(), "RESERVATION", id.toString(), note, summary);
  }

  private static org.springframework.web.server.ResponseStatusException invalidTransition() {
    return error(HttpStatus.CONFLICT, "Статус спора уже изменился.");
  }
}

package kz.damtap.backend.shared.audit;

import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

@Service
public class AuditLog {
  public static final String LEGACY_ACTOR = "legacy-admin-key";

  private final EntityManager entities;
  private final Clock clock;

  AuditLog(EntityManager entities, Clock clock) {
    this.entities = entities;
    this.clock = clock;
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public void record(
      String actor,
      String action,
      String type,
      String target,
      @Nullable String reason,
      String change) {
    var event = new AuditEvent();
    event.id = UUID.randomUUID();
    event.actorId = actor;
    event.action = action;
    event.targetType = type;
    event.targetId = target;
    event.reason = reason;
    event.changeSummary = change;
    event.occurredAt = clock.instant();
    String requestId = MDC.get("requestId");
    event.correlationId = requestId == null ? UUID.randomUUID() : UUID.fromString(requestId);
    entities.persist(event);
  }
}

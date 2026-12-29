package kz.damtap.backend.shared.audit;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "administration_events")
class AuditEvent {
  @Id UUID id;

  @Column(nullable = false, length = 200)
  String actorId;

  @Column(nullable = false, length = 40)
  String action;

  @Column(nullable = false, length = 24)
  String targetType;

  @Column(nullable = false, length = 200)
  String targetId;

  @Column(nullable = false)
  Instant occurredAt;

  @Column(length = 1000)
  String reason;

  @Column(nullable = false, length = 80)
  String changeSummary;

  @Column(nullable = false)
  UUID correlationId;

  protected AuditEvent() {}
}

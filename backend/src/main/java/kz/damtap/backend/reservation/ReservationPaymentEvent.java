package kz.damtap.backend.reservation;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import kz.damtap.backend.reservation.ReservationModels.PaymentInput;
import kz.damtap.backend.reservation.ReservationModels.PaymentRevision;
import org.springframework.lang.Nullable;

@Entity
@Table(
    name = "reservation_payment_events",
    uniqueConstraints = {
      @UniqueConstraint(columnNames = {"reservation_id", "request_id"}),
      @UniqueConstraint(columnNames = {"reservation_id", "revision"})
    })
class ReservationPaymentEvent {
  @Id private UUID id;

  @Column(nullable = false)
  private UUID reservationId;

  @Column(nullable = false)
  private UUID requestId;

  @Column(nullable = false, length = 200)
  private String actor;

  @Column(nullable = false)
  private int amountKzt;

  @Column(nullable = false)
  private int revision;

  @Nullable
  @Column(length = 200)
  private String reason;

  @Column(nullable = false)
  private Instant recordedAt;

  protected ReservationPaymentEvent() {}

  ReservationPaymentEvent(UUID reservation, String actor, PaymentInput input, Instant recordedAt) {
    this.id = UUID.randomUUID();
    this.reservationId = reservation;
    this.requestId = input.requestId();
    this.actor = actor;
    this.amountKzt = input.amountKzt();
    this.revision = input.expectedRevision() + 1;
    this.reason = input.reason();
    this.recordedAt = recordedAt;
  }

  boolean matches(String subject, PaymentInput input) {
    return actor.equals(subject)
        && amountKzt == input.amountKzt()
        && revision - 1 == input.expectedRevision()
        && Objects.equals(reason, input.reason());
  }

  PaymentRevision view() {
    return new PaymentRevision(amountKzt, revision, recordedAt, reason);
  }
}

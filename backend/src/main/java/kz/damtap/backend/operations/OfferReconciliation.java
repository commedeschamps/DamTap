package kz.damtap.backend.operations;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import kz.damtap.backend.operations.OperationsModels.CountInput;
import kz.damtap.backend.operations.OperationsModels.CountView;
import org.springframework.lang.Nullable;

@Entity
@Table(
    name = "offer_reconciliations",
    uniqueConstraints = @UniqueConstraint(columnNames = {"offer_id", "revision"}))
class OfferReconciliation {
  @Id private UUID id;

  @Column(nullable = false, length = 36)
  private String offerId;

  @Column(nullable = false)
  private int revision;

  @Column(nullable = false)
  private int remaining;

  @Column(nullable = false)
  private int donated;

  @Column(nullable = false)
  private int discarded;

  @Column(nullable = false)
  private int other;

  @Nullable private Integer wasteGrams;

  @Nullable
  @Column(length = 200)
  private String otherNote;

  @Nullable
  @Column(length = 200)
  private String reason;

  @Column(nullable = false, length = 200)
  private String actor;

  @Column(nullable = false)
  private Instant recordedAt;

  protected OfferReconciliation() {}

  OfferReconciliation(String offerId, String actor, CountInput input, Instant recordedAt) {
    this.id = UUID.randomUUID();
    this.offerId = offerId;
    this.actor = actor;
    this.recordedAt = recordedAt;
    revision = input.expectedRevision() + 1;
    remaining = input.remaining();
    donated = input.donated();
    discarded = input.discarded();
    other = input.other();
    wasteGrams = input.wasteGrams();
    otherNote = input.otherNote();
    reason = input.reason();
  }

  CountView view() {
    return new CountView(
        revision, remaining, donated, discarded, other, wasteGrams, otherNote, reason, recordedAt);
  }
}

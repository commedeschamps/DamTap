package kz.damtap.backend.operations;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import org.springframework.lang.Nullable;

@Entity
@Table(name = "offer_stock_movements")
class OfferStockMovement {
  @Id private UUID id;

  @Column(nullable = false, length = 36)
  private String offerId;

  @Column(nullable = false)
  private int delta;

  @Column(nullable = false, length = 200)
  private String actor;

  @Column(nullable = false)
  private Instant recordedAt;

  @Nullable
  @Column(length = 200)
  private String reason;

  protected OfferStockMovement() {}

  OfferStockMovement(
      String offerId, int delta, String actor, Instant recordedAt, @Nullable String reason) {
    this.id = UUID.randomUUID();
    this.offerId = offerId;
    this.delta = delta;
    this.actor = actor;
    this.recordedAt = recordedAt;
    this.reason = reason;
  }
}

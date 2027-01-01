package kz.damtap.backend.offer;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "offer_photos")
class OfferPhoto {
  @Id private UUID id;

  @Column(nullable = false)
  private UUID restaurantId;

  @Column(nullable = false)
  private Instant createdAt;

  @Column(nullable = false)
  private boolean ready;

  protected OfferPhoto() {}

  OfferPhoto(UUID id, UUID restaurantId, Instant createdAt) {
    this.id = id;
    this.restaurantId = restaurantId;
    this.createdAt = createdAt;
  }

  UUID id() {
    return id;
  }

  UUID restaurantId() {
    return restaurantId;
  }

  Instant createdAt() {
    return createdAt;
  }

  boolean ready() {
    return ready;
  }

  void markReady() {
    ready = true;
  }

  String key() {
    return restaurantId + "/" + id + ".jpg";
  }
}

package kz.damtap.backend.shared;

import java.time.Instant;
import java.util.UUID;

/** The producing transaction records these customer-visible changes. */
public interface CustomerActivity {
  enum Type {
    CONFIRMED,
    CANCELLED,
    PICKUP_REMINDER,
    PICKED_UP,
    EXPIRED,
    NEW_OFFERS
  }

  void reservation(Type type, UUID reservation, Instant occurredAt, Instant availableAt);

  void publication(UUID restaurant, String offer, Instant publishedAt);
}

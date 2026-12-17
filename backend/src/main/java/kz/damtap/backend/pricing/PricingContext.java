package kz.damtap.backend.pricing;

import java.time.Instant;
import java.util.OptionalInt;

/** Server-owned inputs; absent historical values stay unknown for legacy records. Whole KZT. */
public record PricingContext(
    int retailPrice,
    OptionalInt initialMarketplacePrice,
    int currentPrice,
    int minimumPrice,
    Instant pickupStartsAt,
    Instant endsAt,
    OptionalInt initialInventory,
    int remainingInventory,
    PricingMode mode) {
  public PricingContext(
      int retailPrice,
      OptionalInt initialMarketplacePrice,
      int currentPrice,
      int minimumPrice,
      Instant pickupStartsAt,
      Instant endsAt,
      OptionalInt initialInventory,
      int remainingInventory) {
    this(
        retailPrice,
        initialMarketplacePrice,
        currentPrice,
        minimumPrice,
        pickupStartsAt,
        endsAt,
        initialInventory,
        remainingInventory,
        null);
  }

  public PricingContext {
    if (currentPrice < 1
        || currentPrice > 1_000_000
        || retailPrice < currentPrice
        || minimumPrice < 1
        || minimumPrice > currentPrice
        || remainingInventory < 0)
      throw new IllegalArgumentException("Invalid server pricing context");
    java.util.Objects.requireNonNull(pickupStartsAt);
    java.util.Objects.requireNonNull(endsAt);
    if (!pickupStartsAt.isBefore(endsAt))
      throw new IllegalArgumentException("Invalid pickup window");
    java.util.Objects.requireNonNull(initialMarketplacePrice);
    java.util.Objects.requireNonNull(initialInventory);
    if (initialMarketplacePrice.isPresent()
        && (initialMarketplacePrice.getAsInt() < minimumPrice
            || initialMarketplacePrice.getAsInt() > retailPrice))
      throw new IllegalArgumentException("Invalid initial marketplace price");
    if (initialInventory.isPresent() && initialInventory.getAsInt() < remainingInventory)
      throw new IllegalArgumentException("Invalid initial inventory");
  }
}

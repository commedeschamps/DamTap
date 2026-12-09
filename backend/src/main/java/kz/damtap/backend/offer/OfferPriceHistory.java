package kz.damtap.backend.offer;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "offer_price_history")
public class OfferPriceHistory {
  @Id private UUID id;

  @Column(name = "offer_id", nullable = false, length = 36)
  private String offerId;

  private int previousPrice;
  private int newPrice;
  private int previousMinimumPrice;
  private int newMinimumPrice;

  @Column(nullable = false, length = 64)
  private String strategy;

  @Column(nullable = false, length = 200)
  private String reason;

  @Column(nullable = false)
  private Instant recordedAt;

  protected OfferPriceHistory() {}

  private OfferPriceHistory(
      UUID id,
      String offerId,
      int previousPrice,
      int newPrice,
      int previousMinimumPrice,
      int newMinimumPrice,
      String strategy,
      String reason,
      Instant recordedAt) {
    this.id = id;
    this.offerId = offerId;
    this.previousPrice = previousPrice;
    this.newPrice = newPrice;
    this.previousMinimumPrice = previousMinimumPrice;
    this.newMinimumPrice = newMinimumPrice;
    this.strategy = strategy;
    this.reason = reason;
    this.recordedAt = recordedAt;
  }

  static OfferPriceHistory record(
      String offerId,
      int previousPrice,
      int newPrice,
      int previousMinimumPrice,
      int newMinimumPrice,
      String strategy,
      String reason,
      Instant recordedAt) {
    String cleanOfferId = requireText(offerId, 36);
    String cleanStrategy = requireText(strategy, 64);
    String cleanReason = requireText(reason, 200);
    Objects.requireNonNull(recordedAt);
    requirePricePair(previousPrice, previousMinimumPrice);
    requirePricePair(newPrice, newMinimumPrice);
    return new OfferPriceHistory(
        UUID.randomUUID(),
        cleanOfferId,
        previousPrice,
        newPrice,
        previousMinimumPrice,
        newMinimumPrice,
        cleanStrategy,
        cleanReason,
        recordedAt);
  }

  private static String requireText(String value, int maxLength) {
    String clean = Objects.requireNonNull(value).strip();
    if (clean.isEmpty() || clean.length() > maxLength) {
      throw new IllegalArgumentException("Invalid offer price history text");
    }
    return clean;
  }

  private static void requirePricePair(int price, int minimumPrice) {
    if (price < 1 || price > 1_000_000 || minimumPrice < 1 || minimumPrice > price) {
      throw new IllegalArgumentException("Invalid offer price history entry");
    }
  }

  public UUID id() {
    return id;
  }

  public String offerId() {
    return offerId;
  }

  public int previousPrice() {
    return previousPrice;
  }

  public int newPrice() {
    return newPrice;
  }

  public int previousMinimumPrice() {
    return previousMinimumPrice;
  }

  public int newMinimumPrice() {
    return newMinimumPrice;
  }

  public String strategy() {
    return strategy;
  }

  public String reason() {
    return reason;
  }

  public Instant recordedAt() {
    return recordedAt;
  }
}

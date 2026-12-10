package kz.damtap.backend.pricing;

import java.time.Duration;
import java.time.Instant;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Time-and-inventory markdown using whole-KZT integer math and injected evaluation timestamps. */
@Component
@ConditionalOnProperty(name = "app.pricing.strategy", havingValue = "dynamic")
final class DynamicMarkdownPricingStrategy implements PricingStrategy {
  private static final long BPS_SCALE = 10_000L;
  private static final int ROUNDING_STEP_KZT = 10;

  @Override
  public String name() {
    return "dynamic-markdown-v1";
  }

  @Override
  public int unitPrice(PricingContext context, Instant evaluatedAt) {
    if (context.currentPrice() == context.minimumPrice()
        || !evaluatedAt.isAfter(context.pickupStartsAt())) {
      return context.currentPrice();
    }
    long totalMillis = Duration.between(context.pickupStartsAt(), context.endsAt()).toMillis();
    long elapsedMillis =
        Math.min(totalMillis, Duration.between(context.pickupStartsAt(), evaluatedAt).toMillis());
    long timeProgressBps = (elapsedMillis * BPS_SCALE) / totalMillis;
    long timeFactorBps = timeStageBps(timeProgressBps);
    if (timeFactorBps == 0L) {
      return context.currentPrice();
    }
    long inventoryFactorBps = inventoryFactorBps(context);
    long effectiveMarkdownBps = (timeFactorBps * inventoryFactorBps) / BPS_SCALE;
    long markdownRange = (long) context.currentPrice() - context.minimumPrice();
    long discount = (markdownRange * effectiveMarkdownBps) / BPS_SCALE;
    int rawPrice = context.currentPrice() - (int) discount;
    int roundedPrice = (rawPrice / ROUNDING_STEP_KZT) * ROUNDING_STEP_KZT;
    return Math.max(context.minimumPrice(), Math.min(context.currentPrice(), roundedPrice));
  }

  private static long timeStageBps(long timeProgressBps) {
    if (timeProgressBps < 2_500L) return 0L;
    if (timeProgressBps < 5_000L) return 2_500L;
    if (timeProgressBps < 7_500L) return 5_500L;
    if (timeProgressBps < 9_000L) return 8_000L;
    return BPS_SCALE;
  }

  private static long inventoryFactorBps(PricingContext context) {
    if (context.initialInventory().isEmpty() || context.initialInventory().getAsInt() <= 0) {
      return BPS_SCALE;
    }
    long remainingRatioBps =
        ((long) context.remainingInventory() * BPS_SCALE) / context.initialInventory().getAsInt();
    return 5_000L + (remainingRatioBps / 2L);
  }
}

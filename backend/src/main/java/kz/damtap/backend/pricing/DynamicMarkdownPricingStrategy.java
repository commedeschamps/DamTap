package kz.damtap.backend.pricing;

import java.time.Duration;
import java.time.Instant;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Time-and-inventory markdown using whole-KZT integer math and injected evaluation timestamps. */
@Component
@ConditionalOnProperty(name = "app.pricing.strategy", havingValue = "dynamic")
final class DynamicMarkdownPricingStrategy implements PricingStrategy {
  private static final long BPS_SCALE = 10_000L;
  private static final int ROUNDING_STEP_KZT = 10;

  private final int quarter;
  private final int half;
  private final int threeQuarters;
  private final int finalStage;

  DynamicMarkdownPricingStrategy() {
    this(2500, 5500, 8000, 10000);
  }

  @Autowired
  DynamicMarkdownPricingStrategy(
      @Value("${app.pricing.markdown.quarter:2500}") int quarter,
      @Value("${app.pricing.markdown.half:5500}") int half,
      @Value("${app.pricing.markdown.three-quarters:8000}") int threeQuarters,
      @Value("${app.pricing.markdown.final-stage:10000}") int finalStage) {
    if (quarter < 0
        || half < quarter
        || threeQuarters < half
        || finalStage < threeQuarters
        || finalStage > BPS_SCALE) {
      throw new IllegalArgumentException(
          "Markdown stages must be ordered between 0 and 10000 basis points");
    }
    this.quarter = quarter;
    this.half = half;
    this.threeQuarters = threeQuarters;
    this.finalStage = finalStage;
  }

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
    if (totalMillis == 0) return context.currentPrice();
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

  private long timeStageBps(long timeProgressBps) {
    if (timeProgressBps < 2_500L) return 0L;
    if (timeProgressBps < 5_000L) return quarter;
    if (timeProgressBps < 7_500L) return half;
    if (timeProgressBps < 9_000L) return threeQuarters;
    return finalStage;
  }

  private static long inventoryFactorBps(PricingContext context) {
    if (context.initialInventory().isEmpty() || context.initialInventory().getAsInt() <= 0) {
      return BPS_SCALE;
    }
    long remainingRatioBps =
        ((long) context.remainingInventory() * BPS_SCALE) / context.initialInventory().getAsInt();
    return switch (context.effectivePriority()) {
      case WASTE_REDUCTION -> 7_500L + (remainingRatioBps / 4L);
      case REVENUE_RECOVERY -> 2_500L + ((remainingRatioBps * 3L) / 4L);
      case BALANCED -> 5_000L + (remainingRatioBps / 2L);
    };
  }
}

package kz.damtap.backend.pricing;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.OptionalInt;
import org.junit.jupiter.api.Test;

class DynamicMarkdownPricingStrategyTest {
  private static final Instant START = Instant.parse("2026-12-06T10:00:00Z");
  private static final Instant END = Instant.parse("2026-12-06T14:00:00Z"); // 4h = 240m
  private final DynamicMarkdownPricingStrategy strategy = new DynamicMarkdownPricingStrategy();

  private PricingContext context(int currentPrice, int minimumPrice, int initial, int remaining) {
    return new PricingContext(
        2000,
        OptionalInt.of(currentPrice),
        currentPrice,
        minimumPrice,
        START,
        END,
        OptionalInt.of(initial),
        remaining);
  }

  @Test
  void beforeOrAtPickupStartKeepsCurrentPrice() {
    var ctx = context(1000, 500, 4, 4);
    assertThat(strategy.unitPrice(ctx, START.minusSeconds(600))).isEqualTo(1000);
    assertThat(strategy.unitPrice(ctx, START)).isEqualTo(1000);
  }

  @Test
  void appliesMonotonicTimeStagesForFullInventory() {
    var ctx = context(1000, 500, 4, 4);
    // <25% elapsed (30m / 240m = 12.5%) -> 0% markdown
    assertThat(strategy.unitPrice(ctx, START.plusSeconds(30 * 60))).isEqualTo(1000);
    // 25%..50% elapsed (90m / 240m = 37.5%) -> 25% of 500 = 125 -> 875 -> 870
    assertThat(strategy.unitPrice(ctx, START.plusSeconds(90 * 60))).isEqualTo(870);
    // 50%..75% elapsed (150m / 240m = 62.5%) -> 55% of 500 = 275 -> 725 -> 720
    assertThat(strategy.unitPrice(ctx, START.plusSeconds(150 * 60))).isEqualTo(720);
    // 75%..90% elapsed (190m / 240m = 79.16%) -> 80% of 500 = 400 -> 600
    assertThat(strategy.unitPrice(ctx, START.plusSeconds(190 * 60))).isEqualTo(600);
    // >=90% elapsed (225m / 240m = 93.75%) -> 100% of 500 = 500 -> 500
    assertThat(strategy.unitPrice(ctx, START.plusSeconds(225 * 60))).isEqualTo(500);
    // At or past endsAt clamps elapsed to 100%
    assertThat(strategy.unitPrice(ctx, END)).isEqualTo(500);
  }

  @Test
  void scarceInventoryReducesDiscountComparedToFullInventory() {
    Instant t79 = START.plusSeconds(190 * 60);
    int fullStockPrice = strategy.unitPrice(context(1000, 500, 4, 4), t79);
    int halfStockPrice = strategy.unitPrice(context(1000, 500, 4, 2), t79);
    int scarceStockPrice = strategy.unitPrice(context(1000, 500, 4, 1), t79);

    assertThat(fullStockPrice).isEqualTo(600);
    assertThat(halfStockPrice).isEqualTo(700);
    assertThat(scarceStockPrice).isEqualTo(750);
    assertThat(scarceStockPrice).isGreaterThan(halfStockPrice).isGreaterThan(fullStockPrice);
  }

  @Test
  void clampsToMinimumPriceEvenWithTenKztRoundingAndEqualBounds() {
    var equalBounds = context(505, 505, 4, 4);
    assertThat(strategy.unitPrice(equalBounds, START.plusSeconds(225 * 60))).isEqualTo(505);

    var oddFloor = context(1000, 505, 4, 4);
    // At 93.75% elapsed, rawPrice = 505, rounded down to 500 would cross 505 -> clamped to 505
    assertThat(strategy.unitPrice(oddFloor, START.plusSeconds(225 * 60))).isEqualTo(505);
  }

  @Test
  void handlesMissingOrZeroInitialInventorySafely() {
    Instant t79 = START.plusSeconds(190 * 60);
    var legacy =
        new PricingContext(
            2000, OptionalInt.empty(), 1000, 500, START, END, OptionalInt.empty(), 2);
    var zeroInitial =
        new PricingContext(2000, OptionalInt.of(1000), 1000, 500, START, END, OptionalInt.of(0), 0);

    assertThat(strategy.unitPrice(legacy, t79)).isEqualTo(600);
    assertThat(strategy.unitPrice(zeroInitial, t79)).isEqualTo(600);
  }

  @Test
  void worksThroughPricingServiceWithInjectedClock() {
    Instant evaluatedAt = START.plusSeconds(190 * 60);
    var service = new PricingService(strategy, Clock.fixed(evaluatedAt, ZoneOffset.UTC));
    var result = service.quote(context(1000, 500, 4, 4));
    assertThat(result.unitPrice()).isEqualTo(600);
    assertThat(result.evaluatedAt()).isEqualTo(evaluatedAt);
  }

  @Test
  void priorityProfilesAdjustMarkdownSlopeWithinBounds() {
    Instant t79 = START.plusSeconds(190 * 60);
    var waste =
        new PricingContext(
            2000,
            OptionalInt.of(1000),
            1000,
            500,
            START,
            END,
            OptionalInt.of(4),
            1,
            PricingMode.DYNAMIC,
            PricingPriority.WASTE_REDUCTION);
    var balanced =
        new PricingContext(
            2000,
            OptionalInt.of(1000),
            1000,
            500,
            START,
            END,
            OptionalInt.of(4),
            1,
            PricingMode.DYNAMIC,
            PricingPriority.BALANCED);
    var revenue =
        new PricingContext(
            2000,
            OptionalInt.of(1000),
            1000,
            500,
            START,
            END,
            OptionalInt.of(4),
            1,
            PricingMode.DYNAMIC,
            PricingPriority.REVENUE_RECOVERY);

    int wastePrice = strategy.unitPrice(waste, t79);
    int balancedPrice = strategy.unitPrice(balanced, t79);
    int revenuePrice = strategy.unitPrice(revenue, t79);

    assertThat(wastePrice).isGreaterThanOrEqualTo(500).isLessThan(balancedPrice);
    assertThat(balancedPrice).isLessThan(revenuePrice);
    assertThat(revenuePrice).isLessThanOrEqualTo(1000);
  }
}

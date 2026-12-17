package kz.damtap.backend.pricing;

import static org.assertj.core.api.Assertions.*;

import java.time.*;
import java.util.OptionalInt;
import org.junit.jupiter.api.Test;

class PricingServiceTest {
  private final Instant now = Instant.parse("2026-12-06T12:00:00Z");
  private final Clock clock = Clock.fixed(now, ZoneOffset.UTC);

  private PricingContext context(Instant end, int stock) {
    return new PricingContext(
        1500, OptionalInt.of(750), 750, 500, now.minusSeconds(60), end, OptionalInt.of(3), stock);
  }

  @Test
  void staticStrategyPreservesWholeKztAndInjectedTime() {
    var result =
        new PricingService(new StaticPricingStrategy(), clock)
            .quote(context(now.plusSeconds(60), 3));
    assertThat(result.unitPrice()).isEqualTo(750);
    assertThat(result.evaluatedAt()).isEqualTo(now);
  }

  @Test
  void pricingCannotReviveExpiredOrSoldOutFood() {
    var service = new PricingService(new StaticPricingStrategy(), clock);
    assertThatThrownBy(() -> service.quote(context(now, 3)))
        .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
    assertThatThrownBy(() -> service.quote(context(now.plusSeconds(60), 0)))
        .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
  }

  @Test
  void strategyCannotCrossMinimumOrRetailPrice() {
    for (int invalid : new int[] {-1, 0, 499, 1501, Integer.MAX_VALUE})
      assertThatThrownBy(
              () ->
                  new PricingService((context, time) -> invalid, clock)
                      .quote(context(now.plusSeconds(60), 3)))
          .isInstanceOf(IllegalStateException.class);
  }

  @Test
  void legacyHistoryMayStayUnknownButAmountsMustBeValid() {
    var legacy =
        new PricingContext(
            1500,
            OptionalInt.empty(),
            750,
            750,
            now.minusSeconds(60),
            now.plusSeconds(60),
            OptionalInt.empty(),
            3);
    assertThat(new PricingService(new StaticPricingStrategy(), clock).quote(legacy).unitPrice())
        .isEqualTo(750);
    assertThatThrownBy(
            () ->
                new PricingContext(
                    100,
                    OptionalInt.empty(),
                    -1,
                    0,
                    now.minusSeconds(60),
                    now,
                    OptionalInt.empty(),
                    1))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(
            () ->
                new PricingContext(
                    100, OptionalInt.empty(), 100, 50, now, now, OptionalInt.empty(), 1))
        .isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void equalInputsAndClockProduceIdenticalQuotesAndInclusivePriceBounds() {
    var context = context(now.plusSeconds(60), 3);
    var service = new PricingService(new StaticPricingStrategy(), clock);
    assertThat(service.quote(context)).isEqualTo(service.quote(context));
    assertThat(
            new PricingService((input, time) -> input.minimumPrice(), clock)
                .quote(context)
                .unitPrice())
        .isEqualTo(500);
    assertThat(
            new PricingService((input, time) -> input.retailPrice(), clock)
                .quote(context)
                .unitPrice())
        .isEqualTo(1500);
  }

  @Test
  void configuredStageIsDeterministicAndOrdered() {
    var dynamic = new DynamicMarkdownPricingStrategy(500, 2000, 3000, 4000);
    var active = context(now.plusSeconds(60), 3);
    assertThat(dynamic.unitPrice(active, now)).isEqualTo(700);
    assertThat(dynamic.unitPrice(active, now)).isEqualTo(dynamic.unitPrice(active, now));
    assertThatThrownBy(() -> new DynamicMarkdownPricingStrategy(2000, 500, 3000, 4000))
        .isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void effectivePriceReflectsActiveQuoteRetainsStoredPriceWhenInactiveAndReportsStrategyName() {
    var dynamic = new DynamicMarkdownPricingStrategy();
    var service = new PricingService(dynamic, clock);
    var active =
        new PricingContext(
            2000,
            OptionalInt.of(1000),
            1000,
            500,
            now.minusSeconds(190 * 60),
            now.plusSeconds(50 * 60),
            OptionalInt.of(4),
            4);
    assertThat(service.effectivePrice(active)).isEqualTo(600);
    assertThat(service.strategyName()).isEqualTo("dynamic-markdown-v1");

    var expired =
        new PricingContext(
            2000,
            OptionalInt.of(1000),
            1000,
            500,
            now.minusSeconds(100),
            now,
            OptionalInt.of(4),
            4);
    assertThat(service.effectivePrice(expired)).isEqualTo(1000);

    var soldOut =
        new PricingContext(
            2000,
            OptionalInt.of(1000),
            1000,
            500,
            now.minusSeconds(100),
            now.plusSeconds(100),
            OptionalInt.of(4),
            0);
    assertThat(service.effectivePrice(soldOut)).isEqualTo(1000);

    assertThat(new PricingService(new StaticPricingStrategy(), clock).strategyName())
        .isEqualTo("static");
    assertThat(new PricingService((input, time) -> input.currentPrice(), clock).strategyName())
        .isEqualTo("custom");
  }
}

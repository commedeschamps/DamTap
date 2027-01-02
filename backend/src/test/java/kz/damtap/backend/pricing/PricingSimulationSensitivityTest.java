package kz.damtap.backend.pricing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import kz.damtap.backend.pricing.PricingSimulation.DemandProfile;
import kz.damtap.backend.pricing.PricingSimulation.EventType;
import kz.damtap.backend.pricing.PricingSimulation.OfferSpec;
import kz.damtap.backend.pricing.PricingSimulation.SimulationEvent;
import kz.damtap.backend.pricing.PricingSimulation.SimulationResult;
import kz.damtap.backend.pricing.PricingSimulation.StepRecord;
import org.junit.jupiter.api.Test;

class PricingSimulationSensitivityTest {
  private static final Instant START = Instant.parse("2026-12-06T10:00:00Z");
  private static final Instant END = Instant.parse("2026-12-06T14:00:00Z");

  private final DynamicMarkdownPricingStrategy dynamic = new DynamicMarkdownPricingStrategy();
  private final StaticPricingStrategy staticPricing = new StaticPricingStrategy();

  private OfferSpec spec(PricingMode mode, PricingPriority priority, int initialInventory) {
    return new OfferSpec(2000, 1000, 500, START, END, initialInventory, mode, priority);
  }

  @Test
  void sameSeedProducesIdenticalResultsAndDifferentSeedsDiverge() {
    OfferSpec offer = spec(PricingMode.DYNAMIC, PricingPriority.BALANCED, 12);
    List<SimulationEvent> demandA =
        PricingSimulation.generateSeededDemand(
            42L, START, END, 25, 550, 950, DemandProfile.UNIFORM);
    List<SimulationEvent> demandB =
        PricingSimulation.generateSeededDemand(
            42L, START, END, 25, 550, 950, DemandProfile.UNIFORM);
    List<SimulationEvent> demandOther =
        PricingSimulation.generateSeededDemand(
            99L, START, END, 25, 550, 950, DemandProfile.UNIFORM);

    SimulationResult runA = PricingSimulation.simulate(dynamic, offer, demandA);
    SimulationResult runB = PricingSimulation.simulate(dynamic, offer, demandB);

    assertThat(runA).isEqualTo(runB);
    assertThat(demandA).isEqualTo(demandB);
    assertThat(demandOther).isNotEqualTo(demandA);
  }

  @Test
  void sortsUnsortedEventsWithoutMutatingCallerList() {
    OfferSpec offer = spec(PricingMode.DYNAMIC, PricingPriority.BALANCED, 4);
    SimulationEvent late = SimulationEvent.demand(START.plus(Duration.ofMinutes(200)), 1, 1000);
    SimulationEvent early = SimulationEvent.demand(START.plus(Duration.ofMinutes(30)), 1, 1000);
    List<SimulationEvent> callerList = new ArrayList<>(List.of(late, early));

    SimulationResult result = PricingSimulation.simulate(dynamic, offer, callerList);

    assertThat(callerList).containsExactly(late, early);
    assertThat(result.steps()).extracting(StepRecord::at).containsExactly(early.at(), late.at());
    assertThat(result.steps().get(0).quotedPrice()).isEqualTo(1000);
    assertThat(result.steps().get(1).quotedPrice()).isLessThan(1000);
  }

  @Test
  void emptyEventsFallBackToInitialPriceAndZeroRatios() {
    OfferSpec offer = spec(PricingMode.DYNAMIC, PricingPriority.BALANCED, 5);
    SimulationResult result = PricingSimulation.simulate(dynamic, offer, List.of());

    assertThat(result.strategyName()).isEqualTo("dynamic-markdown-v1");
    assertThat(result.allocatedInventory()).isEqualTo(5);
    assertThat(result.soldUnits()).isZero();
    assertThat(result.remainingUnits()).isEqualTo(5);
    assertThat(result.revenueKzt()).isZero();
    assertThat(result.sellThroughBps()).isZero();
    assertThat(result.revenueRecoveryBps()).isZero();
    assertThat(result.averageDiscountBps()).isZero();
    assertThat(result.minQuotedPrice()).isEqualTo(1000);
    assertThat(result.maxQuotedPrice()).isEqualTo(1000);
    assertThat(result.priceReboundCount()).isZero();
  }

  @Test
  void validatesOfferSpecEventsAndDemandGenerationInputs() {
    assertThatThrownBy(
            () ->
                new OfferSpec(
                    2000, 0, 500, START, END, 1, PricingMode.DYNAMIC, PricingPriority.BALANCED))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(
            () ->
                new OfferSpec(
                    900, 1000, 500, START, END, 1, PricingMode.DYNAMIC, PricingPriority.BALANCED))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(
            () ->
                new OfferSpec(
                    2000, 1000, 1100, START, END, 1, PricingMode.DYNAMIC, PricingPriority.BALANCED))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(
            () ->
                new OfferSpec(
                    2000, 1000, 500, END, START, 1, PricingMode.DYNAMIC, PricingPriority.BALANCED))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(
            () ->
                new OfferSpec(
                    2000, 1000, 500, START, END, 0, PricingMode.DYNAMIC, PricingPriority.BALANCED))
        .isInstanceOf(IllegalArgumentException.class);

    assertThatThrownBy(() -> SimulationEvent.demand(START, 0, 500))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> SimulationEvent.demand(START, 1, 0))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> new SimulationEvent(START, EventType.CANCEL, 0, 0))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> new SimulationEvent(START, EventType.CANCEL, 1, 100))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> SimulationEvent.stockCorrection(START, 0))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> new SimulationEvent(START, EventType.STOCK_CORRECTION, 1, 100))
        .isInstanceOf(IllegalArgumentException.class);

    assertThatThrownBy(
            () ->
                PricingSimulation.generateSeededDemand(
                    1L, END, START, 5, 500, 900, DemandProfile.UNIFORM))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(
            () ->
                PricingSimulation.generateSeededDemand(
                    1L, START, END, -1, 500, 900, DemandProfile.UNIFORM))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(
            () ->
                PricingSimulation.generateSeededDemand(
                    1L, START, END, 5, 0, 900, DemandProfile.UNIFORM))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(
            () ->
                PricingSimulation.generateSeededDemand(
                    1L, START, END, 5, 900, 500, DemandProfile.UNIFORM))
        .isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void dynamicMarkdownOutperformsStaticOnPriceSensitiveDemand() {
    OfferSpec dynamicOffer = spec(PricingMode.DYNAMIC, PricingPriority.BALANCED, 15);
    OfferSpec staticOffer = spec(PricingMode.STATIC, PricingPriority.BALANCED, 15);
    List<SimulationEvent> demand =
        PricingSimulation.generateSeededDemand(7L, START, END, 30, 550, 920, DemandProfile.UNIFORM);

    SimulationResult dynamicResult = PricingSimulation.simulate(dynamic, dynamicOffer, demand);
    SimulationResult staticResult = PricingSimulation.simulate(staticPricing, staticOffer, demand);

    assertThat(dynamicResult.sellThroughBps()).isGreaterThan(staticResult.sellThroughBps());
    assertThat(dynamicResult.revenueKzt()).isGreaterThan(staticResult.revenueKzt());
    assertThat(dynamicResult.minQuotedPrice()).isGreaterThanOrEqualTo(500);
    assertThat(dynamicResult.maxQuotedPrice()).isLessThanOrEqualTo(1000);
    assertThat(staticResult.soldUnits()).isZero();
    assertThat(staticResult.revenueRecoveryBps()).isZero();
  }

  @Test
  void earlyHighWtpDemandProtectsMarginAndLateWaitersGetHigherDiscount() {
    OfferSpec offer = spec(PricingMode.DYNAMIC, PricingPriority.BALANCED, 10);
    List<SimulationEvent> earlyHighWtp =
        List.of(
            SimulationEvent.demand(START.plus(Duration.ofMinutes(10)), 2, 1200),
            SimulationEvent.demand(START.plus(Duration.ofMinutes(30)), 2, 1200),
            SimulationEvent.demand(START.plus(Duration.ofMinutes(50)), 2, 1200));

    SimulationResult earlyDynamic = PricingSimulation.simulate(dynamic, offer, earlyHighWtp);
    SimulationResult earlyStatic = PricingSimulation.simulate(staticPricing, offer, earlyHighWtp);
    assertThat(earlyDynamic.revenueKzt()).isEqualTo(earlyStatic.revenueKzt());
    assertThat(earlyDynamic.soldUnits()).isEqualTo(6);

    List<SimulationEvent> frontLoaded =
        PricingSimulation.generateSeededDemand(
            21L, START, END, 25, 600, 1000, DemandProfile.FRONT_LOADED);
    List<SimulationEvent> lateWaiters =
        PricingSimulation.generateSeededDemand(
            21L, START, END, 25, 600, 1000, DemandProfile.LATE_WAITERS);

    SimulationResult frontResult = PricingSimulation.simulate(dynamic, offer, frontLoaded);
    SimulationResult lateResult = PricingSimulation.simulate(dynamic, offer, lateWaiters);
    assertThat(lateResult.averageDiscountBps()).isGreaterThan(frontResult.averageDiscountBps());
  }

  @Test
  void priorityProfilesShiftDiscountDepthAndSellThroughWithinBounds() {
    List<SimulationEvent> demand =
        PricingSimulation.generateSeededDemand(
            13L, START, END, 30, 520, 880, DemandProfile.UNIFORM);

    SimulationResult waste =
        PricingSimulation.simulate(
            dynamic, spec(PricingMode.DYNAMIC, PricingPriority.WASTE_REDUCTION, 15), demand);
    SimulationResult balanced =
        PricingSimulation.simulate(
            dynamic, spec(PricingMode.DYNAMIC, PricingPriority.BALANCED, 15), demand);
    SimulationResult revenue =
        PricingSimulation.simulate(
            dynamic, spec(PricingMode.DYNAMIC, PricingPriority.REVENUE_RECOVERY, 15), demand);

    assertThat(waste.soldUnits()).isGreaterThanOrEqualTo(revenue.soldUnits());
    assertThat(waste.minQuotedPrice()).isLessThanOrEqualTo(revenue.minQuotedPrice());
    assertThat(balanced.minQuotedPrice()).isBetween(500, 1000);
    assertThat(waste.minQuotedPrice()).isGreaterThanOrEqualTo(500);
    assertThat(revenue.maxQuotedPrice()).isLessThanOrEqualTo(1000);
  }

  @Test
  void windowDurationsQuoteIdenticallyAtMatchingFractionsAndCustomStagesAreGentler() {
    int[] progressBps = {1000, 3000, 6000, 8000, 9500};
    List<Integer> shortQuotes = quotesAtFractions(dynamic, Duration.ofMinutes(30), progressBps);
    List<Integer> standardQuotes = quotesAtFractions(dynamic, Duration.ofHours(4), progressBps);
    List<Integer> longQuotes = quotesAtFractions(dynamic, Duration.ofHours(8), progressBps);

    assertThat(shortQuotes).isEqualTo(standardQuotes).isEqualTo(longQuotes);

    DynamicMarkdownPricingStrategy gentler =
        new DynamicMarkdownPricingStrategy(1000, 3000, 6000, 9000);
    List<Integer> gentlerQuotes = quotesAtFractions(gentler, Duration.ofHours(4), progressBps);
    for (int i = 0; i < standardQuotes.size(); i++) {
      assertThat(gentlerQuotes.get(i)).isGreaterThanOrEqualTo(standardQuotes.get(i));
    }
  }

  @Test
  void rejectsEventsAtOrAfterEndAndHandlesSingleMillisecondWindow() {
    OfferSpec offer = spec(PricingMode.DYNAMIC, PricingPriority.BALANCED, 4);
    List<SimulationEvent> events =
        List.of(
            SimulationEvent.demand(START.plus(Duration.ofMinutes(190)), 1, 1000),
            SimulationEvent.demand(END, 1, 1000),
            SimulationEvent.cancel(END, 1),
            SimulationEvent.stockCorrection(END.plusSeconds(10), 2));

    SimulationResult result = PricingSimulation.simulate(dynamic, offer, events);
    assertThat(result.soldUnits()).isEqualTo(1);
    assertThat(result.steps().get(0).accepted()).isTrue();
    assertThat(result.steps().get(1).accepted()).isFalse();
    assertThat(result.steps().get(2).accepted()).isFalse();
    assertThat(result.steps().get(3).accepted()).isFalse();

    List<SimulationEvent> tinyWindow =
        PricingSimulation.generateSeededDemand(
            5L, START, START.plusMillis(1), 2, 500, 600, DemandProfile.UNIFORM);
    assertThat(tinyWindow).hasSize(2).allSatisfy(e -> assertThat(e.at()).isEqualTo(START));
  }

  @Test
  void saleTriggersReboundAndCancelRefundsExactConfirmedSnapshotPrice() {
    OfferSpec offer = spec(PricingMode.DYNAMIC, PricingPriority.BALANCED, 4);
    Instant t1 = START.plus(Duration.ofMinutes(190)); // 79.16% elapsed: full stock -> 600
    Instant t2 = START.plus(Duration.ofMinutes(191)); // remaining 2/4 -> 700 (rebound!)
    Instant t3 = START.plus(Duration.ofMinutes(192)); // cancel 1 at snapshot 600 -> restock to 3/4

    List<SimulationEvent> events =
        List.of(
            SimulationEvent.cancel(START.plus(Duration.ofMinutes(10)), 1),
            SimulationEvent.demand(t1, 2, 1000),
            SimulationEvent.demand(t2, 1, 1000),
            SimulationEvent.cancel(t3, 1));

    SimulationResult result = PricingSimulation.simulate(dynamic, offer, events);

    assertThat(result.steps().get(0).accepted()).isFalse();
    assertThat(result.steps().get(1).quotedPrice()).isEqualTo(600);
    assertThat(result.steps().get(2).quotedPrice()).isEqualTo(700);
    assertThat(result.priceReboundCount()).isEqualTo(1);
    assertThat(result.soldUnits()).isEqualTo(2);
    assertThat(result.cancelledUnits()).isEqualTo(1);
    assertThat(result.remainingUnits()).isEqualTo(2);
    // Sold 2 at 600 (1200) + 1 at 700 (700) - cancelled last confirmed snapshot 700 = 1200
    assertThat(result.revenueKzt()).isEqualTo(1200L);
    assertThat(result.steps().get(3).accepted()).isTrue();
    assertThat(result.steps().get(3).quotedPrice()).isEqualTo(700);
  }

  @Test
  void stockCorrectionsAdjustQuotesClampAtZeroAndHandleZeroAllocation() {
    OfferSpec offer = spec(PricingMode.DYNAMIC, PricingPriority.BALANCED, 4);
    Instant t = START.plus(Duration.ofMinutes(190));

    List<SimulationEvent> adjustEvents =
        List.of(
            SimulationEvent.demand(t, 2, 1000), // 4/4 -> 600, leaves 2/4
            SimulationEvent.demand(t.plusSeconds(5), 1, 100), // rejected probe: 2/4 -> 700
            SimulationEvent.stockCorrection(t.plusSeconds(10), 2), // 4/6 -> 660
            SimulationEvent.stockCorrection(t.plusSeconds(20), -10)); // clamps to 0

    SimulationResult adjusted = PricingSimulation.simulate(dynamic, offer, adjustEvents);
    assertThat(adjusted.steps().get(0).quotedPrice()).isEqualTo(600);
    assertThat(adjusted.steps().get(1).accepted()).isFalse();
    assertThat(adjusted.steps().get(1).quotedPrice()).isEqualTo(700);
    assertThat(adjusted.steps().get(2).accepted()).isTrue();
    assertThat(adjusted.steps().get(2).quantityApplied()).isEqualTo(2);
    assertThat(adjusted.steps().get(2).quotedPrice()).isLessThan(700);
    assertThat(adjusted.steps().get(3).quantityApplied()).isEqualTo(-4);
    assertThat(adjusted.remainingUnits()).isZero();
    assertThat(adjusted.stockAdjustmentNet()).isEqualTo(-2);

    // Zeroing out all stock before any sales leaves allocatedInventory == 0
    SimulationResult zeroed =
        PricingSimulation.simulate(
            dynamic,
            offer,
            List.of(
                SimulationEvent.stockCorrection(t, -4),
                SimulationEvent.stockCorrection(t.plusSeconds(1), -1),
                SimulationEvent.demand(t.plusSeconds(2), 1, 1000)));
    assertThat(zeroed.allocatedInventory()).isZero();
    assertThat(zeroed.sellThroughBps()).isZero();
    assertThat(zeroed.revenueRecoveryBps()).isZero();
    assertThat(zeroed.steps().get(1).accepted()).isFalse();
    assertThat(zeroed.steps().get(2).accepted()).isFalse();
  }

  @Test
  void staticModeControlGroupIgnoresDynamicStrategy() {
    OfferSpec staticOffer = spec(PricingMode.STATIC, PricingPriority.WASTE_REDUCTION, 6);
    List<SimulationEvent> demand =
        PricingSimulation.generateSeededDemand(
            3L, START, END, 15, 700, 1200, DemandProfile.UNIFORM);

    SimulationResult result = PricingSimulation.simulate(dynamic, staticOffer, demand);
    assertThat(result.strategyName()).isEqualTo("static");
    assertThat(result.minQuotedPrice()).isEqualTo(1000);
    assertThat(result.maxQuotedPrice()).isEqualTo(1000);
  }

  private List<Integer> quotesAtFractions(
      PricingStrategy strategy, Duration window, int[] progressBps) {
    Instant end = START.plus(window);
    OfferSpec offer =
        new OfferSpec(
            2000, 1000, 500, START, end, 10, PricingMode.DYNAMIC, PricingPriority.BALANCED);
    List<SimulationEvent> events = new ArrayList<>();
    for (int bps : progressBps) {
      long offsetMillis = (window.toMillis() * bps) / 10_000L;
      events.add(SimulationEvent.demand(START.plusMillis(offsetMillis), 1, 1));
    }
    return PricingSimulation.simulate(strategy, offer, events).steps().stream()
        .map(StepRecord::quotedPrice)
        .toList();
  }
}

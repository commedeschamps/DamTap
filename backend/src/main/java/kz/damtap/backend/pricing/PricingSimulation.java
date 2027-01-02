package kz.damtap.backend.pricing;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.List;
import java.util.Objects;
import java.util.OptionalInt;

/**
 * Deterministic whole-KZT and basis-point simulation engine for pricing policies. Uses injected
 * event timestamps and SplitMix64 mixing so runs are fully reproducible without floating point or
 * {@code java.util.Random}.
 */
public final class PricingSimulation {
  private static final long BPS_SCALE = 10_000L;
  private static final int MAX_PRICE_KZT = 1_000_000;
  private static final long SPLITMIX_INCREMENT = 0x9E3779B97F4A7C15L;
  private static final long SPLITMIX_MULT_1 = 0xBF58476D1CE4E5B9L;
  private static final long SPLITMIX_MULT_2 = 0x94D049BB133111EBL;

  private PricingSimulation() {}

  public enum EventType {
    DEMAND,
    CANCEL,
    STOCK_CORRECTION
  }

  public enum DemandProfile {
    UNIFORM,
    FRONT_LOADED,
    LATE_WAITERS
  }

  public record OfferSpec(
      int retailPrice,
      int initialPrice,
      int minimumPrice,
      Instant pickupStartsAt,
      Instant endsAt,
      int initialInventory,
      PricingMode mode,
      PricingPriority priority) {
    public OfferSpec {
      if (initialPrice < 1
          || initialPrice > MAX_PRICE_KZT
          || retailPrice < initialPrice
          || retailPrice > MAX_PRICE_KZT
          || minimumPrice < 1
          || minimumPrice > initialPrice
          || initialInventory < 1) {
        throw new IllegalArgumentException("Invalid offer specification bounds");
      }
      Objects.requireNonNull(pickupStartsAt, "pickupStartsAt must not be null");
      Objects.requireNonNull(endsAt, "endsAt must not be null");
      if (!pickupStartsAt.isBefore(endsAt)) {
        throw new IllegalArgumentException("pickupStartsAt must be before endsAt");
      }
      Objects.requireNonNull(mode, "mode must not be null");
      Objects.requireNonNull(priority, "priority must not be null");
    }
  }

  public record SimulationEvent(
      Instant at, EventType type, int quantity, int maxWillingnessToPayKzt) {
    public SimulationEvent {
      Objects.requireNonNull(at, "at must not be null");
      Objects.requireNonNull(type, "type must not be null");
      validateEvent(type, quantity, maxWillingnessToPayKzt);
    }

    public static SimulationEvent demand(Instant at, int quantity, int maxWtpKzt) {
      return new SimulationEvent(at, EventType.DEMAND, quantity, maxWtpKzt);
    }

    public static SimulationEvent cancel(Instant at, int quantity) {
      return new SimulationEvent(at, EventType.CANCEL, quantity, 0);
    }

    public static SimulationEvent stockCorrection(Instant at, int delta) {
      return new SimulationEvent(at, EventType.STOCK_CORRECTION, delta, 0);
    }
  }

  public record StepRecord(
      Instant at,
      EventType type,
      int quotedPrice,
      boolean accepted,
      int quantityApplied,
      int remainingAfter) {}

  public record SimulationResult(
      String strategyName,
      int initialInventory,
      int allocatedInventory,
      int soldUnits,
      int cancelledUnits,
      int stockAdjustmentNet,
      int remainingUnits,
      long revenueKzt,
      long retailValueKzt,
      int sellThroughBps,
      int revenueRecoveryBps,
      int averageDiscountBps,
      int minQuotedPrice,
      int maxQuotedPrice,
      int priceReboundCount,
      List<StepRecord> steps) {
    public SimulationResult {
      steps = List.copyOf(steps);
    }
  }

  public static SimulationResult simulate(
      PricingStrategy strategy, OfferSpec spec, List<SimulationEvent> events) {
    Objects.requireNonNull(strategy, "strategy must not be null");
    Objects.requireNonNull(spec, "spec must not be null");
    Objects.requireNonNull(events, "events must not be null");

    List<SimulationEvent> ordered = new ArrayList<>(events);
    ordered.sort(Comparator.comparing(SimulationEvent::at));

    SimulationState state = new SimulationState(spec.initialInventory());
    for (SimulationEvent event : ordered) {
      applyEvent(strategy, spec, event, state);
    }
    return buildResult(strategy, spec, state);
  }

  public static List<SimulationEvent> generateSeededDemand(
      long seed,
      Instant pickupStartsAt,
      Instant endsAt,
      int buyerCount,
      int minWtpKzt,
      int maxWtpKzt,
      DemandProfile profile) {
    validateDemandGeneration(pickupStartsAt, endsAt, buyerCount, minWtpKzt, maxWtpKzt, profile);

    long windowMillis = Duration.between(pickupStartsAt, endsAt).toMillis();
    long wtpSpan = ((long) maxWtpKzt - (long) minWtpKzt) + 1L;
    long rngState = seed;

    List<SimulationEvent> events = new ArrayList<>(buyerCount);
    for (int i = 0; i < buyerCount; i++) {
      rngState += SPLITMIX_INCREMENT;
      int u1 = 1 + (int) Long.remainderUnsigned(mix64(rngState), BPS_SCALE - 1L);
      rngState += SPLITMIX_INCREMENT;
      int u2 = 1 + (int) Long.remainderUnsigned(mix64(rngState), BPS_SCALE - 1L);
      int timingBps = selectTimingBps(profile, u1, u2);
      long offsetMillis = computeOffsetMillis(windowMillis, timingBps);

      rngState += SPLITMIX_INCREMENT;
      int wtp = minWtpKzt + (int) Long.remainderUnsigned(mix64(rngState), wtpSpan);
      events.add(SimulationEvent.demand(pickupStartsAt.plusMillis(offsetMillis), 1, wtp));
    }

    events.sort(Comparator.comparing(SimulationEvent::at));
    return List.copyOf(events);
  }

  private static void validateEvent(EventType type, int quantity, int maxWtpKzt) {
    switch (type) {
      case DEMAND -> {
        if (quantity < 1 || maxWtpKzt < 1) {
          throw new IllegalArgumentException("DEMAND requires positive quantity and WTP");
        }
      }
      case CANCEL -> {
        if (quantity < 1 || maxWtpKzt != 0) {
          throw new IllegalArgumentException("CANCEL requires positive quantity and zero WTP");
        }
      }
      case STOCK_CORRECTION -> {
        if (quantity == 0 || maxWtpKzt != 0) {
          throw new IllegalArgumentException(
              "STOCK_CORRECTION requires non-zero delta and zero WTP");
        }
      }
    }
  }

  private static void validateDemandGeneration(
      Instant pickupStartsAt,
      Instant endsAt,
      int buyerCount,
      int minWtpKzt,
      int maxWtpKzt,
      DemandProfile profile) {
    Objects.requireNonNull(pickupStartsAt, "pickupStartsAt must not be null");
    Objects.requireNonNull(endsAt, "endsAt must not be null");
    Objects.requireNonNull(profile, "profile must not be null");
    if (!pickupStartsAt.isBefore(endsAt)) {
      throw new IllegalArgumentException("pickupStartsAt must be before endsAt");
    }
    if (buyerCount < 0 || minWtpKzt < 1 || maxWtpKzt < minWtpKzt) {
      throw new IllegalArgumentException("Invalid demand generation bounds");
    }
  }

  private static void applyEvent(
      PricingStrategy strategy, OfferSpec spec, SimulationEvent event, SimulationState state) {
    switch (event.type()) {
      case DEMAND -> applyDemand(strategy, spec, event, state);
      case CANCEL -> applyCancel(strategy, spec, event, state);
      case STOCK_CORRECTION -> applyStockCorrection(strategy, spec, event, state);
    }
  }

  private static void applyDemand(
      PricingStrategy strategy, OfferSpec spec, SimulationEvent event, SimulationState state) {
    PricingContext ctx = buildContext(spec, state.remaining, state.sold);
    PricingService service = quoteService(strategy, event.at());
    if (!event.at().isBefore(spec.endsAt()) || state.remaining < event.quantity()) {
      int fallbackPrice = service.effectivePrice(ctx, event.at());
      state.recordStep(event.at(), EventType.DEMAND, fallbackPrice, false, 0);
      return;
    }

    int quoted = service.quote(ctx).unitPrice();
    state.recordActiveQuote(quoted);
    if (quoted > event.maxWillingnessToPayKzt()) {
      state.recordStep(event.at(), EventType.DEMAND, quoted, false, 0);
      return;
    }

    int qty = event.quantity();
    state.remaining -= qty;
    state.sold += qty;
    state.revenueKzt += (long) quoted * qty;
    for (int i = 0; i < qty; i++) {
      state.confirmedUnitPrices.addLast(quoted);
    }
    state.recordStep(event.at(), EventType.DEMAND, quoted, true, qty);
  }

  private static void applyCancel(
      PricingStrategy strategy, OfferSpec spec, SimulationEvent event, SimulationState state) {
    PricingService service = quoteService(strategy, event.at());
    if (!event.at().isBefore(spec.endsAt()) || state.sold == 0) {
      PricingContext ctx = buildContext(spec, state.remaining, state.sold);
      int price = service.effectivePrice(ctx, event.at());
      state.recordStep(event.at(), EventType.CANCEL, price, false, 0);
      return;
    }

    int applied = Math.min(event.quantity(), state.sold);
    for (int i = 0; i < applied; i++) {
      state.revenueKzt -= state.confirmedUnitPrices.removeLast();
    }
    state.sold -= applied;
    state.cancelled += applied;
    state.remaining += applied;

    PricingContext updated = buildContext(spec, state.remaining, state.sold);
    int requoted = service.effectivePrice(updated, event.at());
    state.recordStep(event.at(), EventType.CANCEL, requoted, true, applied);
  }

  private static void applyStockCorrection(
      PricingStrategy strategy, OfferSpec spec, SimulationEvent event, SimulationState state) {
    PricingService service = quoteService(strategy, event.at());
    if (!event.at().isBefore(spec.endsAt())) {
      PricingContext ctx = buildContext(spec, state.remaining, state.sold);
      int price = service.effectivePrice(ctx, event.at());
      state.recordStep(event.at(), EventType.STOCK_CORRECTION, price, false, 0);
      return;
    }

    int nextRemaining = Math.max(0, state.remaining + event.quantity());
    int applied = nextRemaining - state.remaining;
    state.remaining = nextRemaining;
    state.stockAdjustmentNet += applied;

    PricingContext updated = buildContext(spec, state.remaining, state.sold);
    int requoted = service.effectivePrice(updated, event.at());
    state.recordStep(event.at(), EventType.STOCK_CORRECTION, requoted, applied != 0, applied);
  }

  private static SimulationResult buildResult(
      PricingStrategy strategy, OfferSpec spec, SimulationState state) {
    int allocated = state.sold + state.remaining;
    long retailValueKzt = (long) allocated * spec.retailPrice();
    int sellThroughBps = allocated == 0 ? 0 : (int) (((long) state.sold * BPS_SCALE) / allocated);
    int revenueRecoveryBps =
        retailValueKzt == 0L ? 0 : (int) ((state.revenueKzt * BPS_SCALE) / retailValueKzt);
    long soldRetailKzt = (long) state.sold * spec.retailPrice();
    int averageDiscountBps =
        soldRetailKzt == 0L
            ? 0
            : (int) (((soldRetailKzt - state.revenueKzt) * BPS_SCALE) / soldRetailKzt);
    int minQuotedPrice =
        state.minQuoted == Integer.MAX_VALUE ? spec.initialPrice() : state.minQuoted;
    int maxQuotedPrice = state.maxQuoted == 0 ? spec.initialPrice() : state.maxQuoted;
    String resolvedStrategyName =
        quoteService(strategy, spec.pickupStartsAt())
            .strategyName(buildContext(spec, spec.initialInventory(), 0));

    return new SimulationResult(
        resolvedStrategyName,
        spec.initialInventory(),
        allocated,
        state.sold,
        state.cancelled,
        state.stockAdjustmentNet,
        state.remaining,
        state.revenueKzt,
        retailValueKzt,
        sellThroughBps,
        revenueRecoveryBps,
        averageDiscountBps,
        minQuotedPrice,
        maxQuotedPrice,
        state.rebounds,
        state.steps);
  }

  private static PricingContext buildContext(OfferSpec spec, int remaining, int sold) {
    int effectiveAllocated = sold + remaining;
    return new PricingContext(
        spec.retailPrice(),
        OptionalInt.of(spec.initialPrice()),
        spec.initialPrice(),
        spec.minimumPrice(),
        spec.pickupStartsAt(),
        spec.endsAt(),
        OptionalInt.of(effectiveAllocated),
        remaining,
        spec.mode(),
        spec.priority());
  }

  private static PricingService quoteService(PricingStrategy strategy, Instant at) {
    return new PricingService(strategy, Clock.fixed(at, ZoneOffset.UTC));
  }

  private static int selectTimingBps(DemandProfile profile, int u1, int u2) {
    return switch (profile) {
      case UNIFORM -> u1;
      case FRONT_LOADED -> Math.min(u1, u2);
      case LATE_WAITERS -> Math.max(u1, u2);
    };
  }

  private static long computeOffsetMillis(long windowMillis, int timingBps) {
    if (windowMillis < 2L) {
      return 0L;
    }
    long raw = (windowMillis * timingBps) / BPS_SCALE;
    return Math.min(windowMillis - 1L, Math.max(1L, raw));
  }

  private static long mix64(long z) {
    long mixed = z;
    mixed = (mixed ^ (mixed >>> 30)) * SPLITMIX_MULT_1;
    mixed = (mixed ^ (mixed >>> 27)) * SPLITMIX_MULT_2;
    return mixed ^ (mixed >>> 31);
  }

  private static final class SimulationState {
    private int remaining;
    private int sold;
    private int cancelled;
    private int stockAdjustmentNet;
    private long revenueKzt;
    private final Deque<Integer> confirmedUnitPrices = new ArrayDeque<>();
    private int minQuoted = Integer.MAX_VALUE;
    private int maxQuoted;
    private int lastActiveQuote = -1;
    private int rebounds;
    private final List<StepRecord> steps = new ArrayList<>();

    private SimulationState(int initialInventory) {
      this.remaining = initialInventory;
    }

    private void recordActiveQuote(int quoted) {
      if (quoted < minQuoted) {
        minQuoted = quoted;
      }
      if (quoted > maxQuoted) {
        maxQuoted = quoted;
      }
      if (lastActiveQuote >= 0 && quoted > lastActiveQuote) {
        rebounds++;
      }
      lastActiveQuote = quoted;
    }

    private void recordStep(
        Instant at, EventType type, int quotedPrice, boolean accepted, int quantityApplied) {
      steps.add(new StepRecord(at, type, quotedPrice, accepted, quantityApplied, remaining));
    }
  }
}

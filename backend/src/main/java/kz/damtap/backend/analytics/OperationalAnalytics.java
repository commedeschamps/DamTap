package kz.damtap.backend.analytics;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import kz.damtap.backend.analytics.AnalyticsModels.PeriodView;
import org.springframework.lang.Nullable;

final class OperationalAnalytics {
  private OperationalAnalytics() {}

  record Inventory(
      long offers,
      long capacityKnown,
      long netCapacity,
      long fulfilled,
      long fulfilledWithCapacity) {
    Inventory plus(Inventory next) {
      return new Inventory(
          offers + next.offers,
          capacityKnown + next.capacityKnown,
          netCapacity + next.netCapacity,
          fulfilled + next.fulfilled,
          fulfilledWithCapacity + next.fulfilledWithCapacity);
    }

    @Nullable
    BigDecimal sellThrough() {
      if (netCapacity == 0) return null;
      return BigDecimal.valueOf(fulfilledWithCapacity)
          .divide(BigDecimal.valueOf(netCapacity), 4, RoundingMode.HALF_UP);
    }
  }

  record Payments(
      long reservationSnapshotKzt, long recordedRevenueKzt, long pickedUp, long recorded) {
    Payments plus(Payments next) {
      return new Payments(
          reservationSnapshotKzt + next.reservationSnapshotKzt,
          recordedRevenueKzt + next.recordedRevenueKzt,
          pickedUp + next.pickedUp,
          recorded + next.recorded);
    }
  }

  record Food(
      long counted,
      long balanced,
      long remaining,
      long donated,
      long discarded,
      long other,
      long wasteGrams,
      long offersWithDiscard,
      long weighed) {
    Food plus(Food next) {
      return new Food(
          counted + next.counted,
          balanced + next.balanced,
          remaining + next.remaining,
          donated + next.donated,
          discarded + next.discarded,
          other + next.other,
          wasteGrams + next.wasteGrams,
          offersWithDiscard + next.offersWithDiscard,
          weighed + next.weighed);
    }
  }

  record Numbers(Inventory inventory, Payments payments, Food food) {
    private static final Numbers EMPTY =
        new Numbers(
            new Inventory(0, 0, 0, 0, 0),
            new Payments(0, 0, 0, 0),
            new Food(0, 0, 0, 0, 0, 0, 0, 0, 0));

    Numbers plus(Numbers next) {
      return new Numbers(
          inventory.plus(next.inventory), payments.plus(next.payments), food.plus(next.food));
    }

    Metrics view() {
      return new Metrics(inventory, payments, food, inventory.sellThrough());
    }
  }

  record Metrics(
      Inventory inventory, Payments payments, Food food, @Nullable BigDecimal sellThrough) {}

  record Segment(String pricingMode, Numbers numbers) {
    SegmentView view() {
      return new SegmentView(pricingMode, numbers.view());
    }
  }

  record SegmentView(String pricingMode, Metrics metrics) {}

  record Report(PeriodView period, Metrics metrics, List<SegmentView> cohorts) {
    Report {
      cohorts = List.copyOf(cohorts);
    }

    static Report of(PeriodView period, List<Segment> segments) {
      var combined = segments.stream().map(Segment::numbers).reduce(Numbers.EMPTY, Numbers::plus);
      return new Report(period, combined.view(), segments.stream().map(Segment::view).toList());
    }
  }
}

package kz.damtap.backend.analytics;

import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.format.annotation.DateTimeFormat.ISO;
import org.springframework.lang.Nullable;

final class AnalyticsModels {
  private AnalyticsModels() {}

  record PeriodInput(
      @NotNull @DateTimeFormat(iso = ISO.DATE) LocalDate from,
      @NotNull @DateTimeFormat(iso = ISO.DATE) LocalDate to,
      @Nullable UUID locationId) {}

  record PeriodView(LocalDate from, LocalDate to, String timeZone, @Nullable UUID locationId) {}

  record Query(UUID restaurant, PeriodView period, Instant startsAt, Instant endsAt, Instant now) {}

  record StatusCounts(long active, long cancelled, long pickedUp, long expired, long noShow) {}

  record Rates(BigDecimal pickup, BigDecimal cancellation, BigDecimal noShow) {
    static Rates of(long reservations, StatusCounts statuses) {
      long pickupOutcomes = statuses.pickedUp() + statuses.expired() + statuses.noShow();
      return new Rates(
          divide(statuses.pickedUp(), pickupOutcomes),
          divide(statuses.cancelled(), reservations),
          divide(statuses.noShow(), pickupOutcomes));
    }

    private static BigDecimal divide(long numerator, long denominator) {
      if (denominator == 0) return BigDecimal.ZERO;
      return BigDecimal.valueOf(numerator)
          .divide(BigDecimal.valueOf(denominator), 4, RoundingMode.HALF_UP);
    }
  }

  record Metrics(
      long reservations,
      StatusCounts reservationsByStatus,
      long reservedPortions,
      long fulfilledPortions,
      long fulfilledGrossValueKzt,
      Rates rates) {
    static final Metrics EMPTY = of(0, new StatusCounts(0, 0, 0, 0, 0), 0, 0, 0);

    static Metrics of(
        long reservations,
        StatusCounts statuses,
        long reservedPortions,
        long fulfilledPortions,
        long fulfilledGrossValueKzt) {
      return new Metrics(
          reservations,
          statuses,
          reservedPortions,
          fulfilledPortions,
          fulfilledGrossValueKzt,
          Rates.of(reservations, statuses));
    }
  }

  record SummaryView(PeriodView period, Metrics metrics) {}

  record DayView(LocalDate date, Metrics metrics) {}

  record DailyView(PeriodView period, List<DayView> items) {
    DailyView {
      items = List.copyOf(items);
    }
  }

  record RankedOfferView(String offerId, String title, UUID locationId, Metrics metrics) {}

  record LocationBreakdownView(UUID locationId, String name, Metrics metrics) {}
}

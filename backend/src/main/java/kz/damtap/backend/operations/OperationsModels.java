package kz.damtap.backend.operations;

import jakarta.validation.constraints.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.lang.Nullable;

public final class OperationsModels {
  private OperationsModels() {}

  public record CountInput(
      @NotNull @Min(0) @Max(Integer.MAX_VALUE - 1) Integer expectedRevision,
      @NotNull @Min(0) @Max(10000) Integer remaining,
      @NotNull @Min(0) @Max(10000) Integer donated,
      @NotNull @Min(0) @Max(10000) Integer discarded,
      @NotNull @Min(0) @Max(10000) Integer other,
      @Nullable @Min(0) @Max(10_000_000) Integer wasteGrams,
      @Nullable @Size(max = 200) String otherNote,
      @Nullable @Size(max = 200) String reason) {
    public CountInput {
      otherNote = clean(otherNote);
      reason = clean(reason);
    }
  }

  public record DayInput(
      @NotNull @Min(0) @Max(Integer.MAX_VALUE - 1) Integer expectedRevision,
      @Nullable @Size(max = 200) String reason) {
    public DayInput {
      reason = clean(reason);
    }
  }

  @Nullable
  private static String clean(@Nullable String value) {
    if (value == null) return null;
    String clean = value.strip();
    return clean.isEmpty() ? null : clean;
  }

  public record CountView(
      int revision,
      int remaining,
      int donated,
      int discarded,
      int other,
      @Nullable Integer wasteGrams,
      @Nullable String otherNote,
      @Nullable String reason,
      Instant recordedAt) {
    int accountedFor() {
      return remaining + donated + discarded + other;
    }
  }

  public record DayEvent(
      int revision, boolean closed, Instant recordedAt, @Nullable String reason) {}

  public record Orders(
      long active,
      long cancelled,
      long pickedUp,
      long expired,
      long noShow,
      long fulfilledPortions,
      long snapshotKzt,
      long recordedKzt,
      long missingPayments) {
    Orders plus(Orders next) {
      return new Orders(
          active + next.active,
          cancelled + next.cancelled,
          pickedUp + next.pickedUp,
          expired + next.expired,
          noShow + next.noShow,
          fulfilledPortions + next.fulfilledPortions,
          snapshotKzt + next.snapshotKzt,
          recordedKzt + next.recordedKzt,
          missingPayments + next.missingPayments);
    }
  }

  public enum Gap {
    OPEN_WINDOW,
    ACTIVE_ORDERS,
    MISSING_PAYMENT,
    MISSING_COUNT,
    UNKNOWN_CAPACITY,
    DISPOSITION_DIFFERENCE
  }

  public record DayOffer(
      String id,
      String title,
      UUID locationId,
      Instant endsAt,
      @Nullable Integer allocated,
      @Nullable Integer capacity,
      long stockAdjustment,
      int bookingAvailable,
      boolean openWindow,
      Orders orders,
      @Nullable CountView count,
      List<Gap> gaps) {
    public DayOffer {
      gaps = List.copyOf(gaps);
    }

    static DayOffer create(
        String id,
        String title,
        UUID locationId,
        Instant endsAt,
        @Nullable Integer allocated,
        @Nullable Integer capacity,
        long stockAdjustment,
        int bookingAvailable,
        boolean openWindow,
        Orders orders,
        @Nullable CountView count) {
      var gaps = new ArrayList<Gap>();
      if (openWindow) gaps.add(Gap.OPEN_WINDOW);
      if (orders.active() > 0) gaps.add(Gap.ACTIVE_ORDERS);
      if (orders.missingPayments() > 0) gaps.add(Gap.MISSING_PAYMENT);
      if (count == null) gaps.add(Gap.MISSING_COUNT);
      if (capacity == null) {
        gaps.add(Gap.UNKNOWN_CAPACITY);
      } else if (count != null && count.accountedFor() != capacity - orders.fulfilledPortions()) {
        gaps.add(Gap.DISPOSITION_DIFFERENCE);
      }
      return new DayOffer(
          id,
          title,
          locationId,
          endsAt,
          allocated,
          capacity,
          stockAdjustment,
          bookingAvailable,
          openWindow,
          orders,
          count,
          gaps);
    }
  }

  public record Publication(
      String id,
      String title,
      UUID locationId,
      Instant publishedAt,
      Instant pickupStartsAt,
      int allocated) {}

  public record DayView(
      LocalDate day,
      String timeZone,
      int revision,
      boolean closed,
      boolean ready,
      Orders orders,
      List<DayOffer> offers,
      List<Publication> publications,
      List<DayEvent> history) {
    public DayView {
      offers = List.copyOf(offers);
      publications = List.copyOf(publications);
      history = List.copyOf(history);
    }
  }
}

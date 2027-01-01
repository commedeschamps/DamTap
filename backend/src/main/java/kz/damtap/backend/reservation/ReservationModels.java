package kz.damtap.backend.reservation;

import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.UUID;
import kz.damtap.backend.offer.Offer;
import org.springframework.lang.Nullable;

public final class ReservationModels {
  private ReservationModels() {}

  public record ReservationInput(
      @NotBlank @Size(max = 36) String offerId,
      @NotNull @Min(1) @Max(10) Integer quantity,
      @Min(1) @Max(1_000_000) @Nullable Integer expectedUnitPrice) {
    public ReservationInput(String offerId, Integer quantity) {
      this(offerId, quantity, null);
    }
  }

  public record ReservationView(
      String id,
      String offerId,
      String title,
      String venue,
      String address,
      int quantity,
      int unitPrice,
      int totalPrice,
      int quantityLeft,
      Instant pickupStartsAt,
      Instant endsAt,
      Instant createdAt,
      String status,
      @Nullable Instant cancelledAt,
      @Nullable Instant pickedUpAt,
      boolean requiresPickupCode,
      String pickupInstructions,
      @Nullable Integer paidAmountKzt,
      @Nullable Instant paidRecordedAt,
      @Nullable UUID restaurantId) {
    static ReservationView from(Reservation reservation, Instant now) {
      Offer offer = reservation.offer();
      return new ReservationView(
          reservation.id().toString(),
          offer.id(),
          offer.title(),
          offer.venue(),
          offer.address(),
          reservation.quantity(),
          reservation.unitPrice(),
          reservation.quantity() * reservation.unitPrice(),
          offer.quantityLeft(),
          offer.pickupStartsAt(),
          offer.endsAt(),
          reservation.createdAt(),
          reservation.effectiveStatus(now),
          reservation.cancelledAt(),
          reservation.pickedUpAt(),
          offer.restaurantId() != null,
          offer.pickupInstructions(),
          reservation.paidAmountKzt(),
          reservation.paidRecordedAt(),
          offer.restaurantId());
    }
  }

  public record PickupCodeView(String code) {
    @Override
    public String toString() {
      return "PickupCodeView[code=redacted]";
    }
  }

  public record PickupInput(@NotNull @Pattern(regexp = "[A-Za-z0-9_-]{22}") String code) {
    @Override
    public String toString() {
      return "PickupInput[code=redacted]";
    }
  }

  public record PaymentInput(
      @NotNull UUID requestId,
      @NotNull @Min(0) @Max(Integer.MAX_VALUE - 1) Integer expectedRevision,
      @NotNull @Min(0) @Max(3_000_000) Integer amountKzt,
      @Nullable @Size(max = 200) String reason) {
    public PaymentInput {
      if (reason != null) {
        reason = reason.strip();
        if (reason.isEmpty()) reason = null;
      }
    }
  }

  public record PaymentRevision(
      int amountKzt, int revision, Instant recordedAt, @Nullable String reason) {}

  public enum PartnerStatus {
    ACTIVE,
    CANCELLED,
    PICKED_UP,
    EXPIRED,
    NO_SHOW
  }

  public record PartnerReservation(
      String id,
      String offerId,
      @Nullable UUID locationId,
      String title,
      int quantity,
      int unitPrice,
      Instant pickupStartsAt,
      Instant endsAt,
      String status,
      @Nullable Instant noShowAt,
      @Nullable Integer paidAmountKzt,
      int paymentRevision) {
    static PartnerReservation from(Reservation reservation, Instant now) {
      Offer offer = reservation.offer();
      return new PartnerReservation(
          reservation.id().toString(),
          offer.id(),
          offer.locationId(),
          offer.title(),
          reservation.quantity(),
          reservation.unitPrice(),
          offer.pickupStartsAt(),
          offer.endsAt(),
          reservation.effectiveStatus(now),
          reservation.noShowAt(),
          reservation.paidAmountKzt(),
          reservation.paymentRevision());
    }
  }
}

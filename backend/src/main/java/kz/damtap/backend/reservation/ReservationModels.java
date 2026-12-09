package kz.damtap.backend.reservation;

import jakarta.validation.constraints.*;
import java.time.Instant;
import kz.damtap.backend.offer.Offer;

public final class ReservationModels {
  private ReservationModels() {}

  public record ReservationInput(
      @NotBlank @Size(max = 36) String offerId, @NotNull @Min(1) @Max(10) Integer quantity) {}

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
      Instant cancelledAt,
      Instant pickedUpAt) {
    static ReservationView from(Reservation reservation) {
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
          reservation.status().name(),
          reservation.cancelledAt(),
          reservation.pickedUpAt());
    }
  }
}

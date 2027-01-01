package kz.damtap.backend.reservation;

import static kz.damtap.backend.security.CustomerSecurity.requireSubject;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import kz.damtap.backend.reservation.ReservationModels.*;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.lang.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@Validated
@RequestMapping("/api/partner/restaurants/{restaurant}/reservations")
@io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "customerBearer")
class FulfillmentController {
  private final FulfillmentService service;
  private final ReservationPayments payments;

  FulfillmentController(FulfillmentService service, ReservationPayments payments) {
    this.service = service;
    this.payments = payments;
  }

  @GetMapping
  PageResponse<PartnerReservation> list(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @RequestParam(required = false) @Nullable UUID locationId,
      @RequestParam(required = false) @Nullable PartnerStatus status,
      @RequestParam(defaultValue = "false") boolean pickupOrder,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.list(
        restaurant, requireSubject(jwt), locationId, status, pickupOrder, page, size);
  }

  @PostMapping("/{id}/pickup")
  PartnerReservation pickup(
      @PathVariable UUID restaurant,
      @PathVariable UUID id,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @RequestBody PickupInput input) {
    return service.pickup(restaurant, requireSubject(jwt), id, input.code());
  }

  @PostMapping("/{id}/payment")
  PaymentRevision payment(
      @PathVariable UUID restaurant,
      @PathVariable UUID id,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @RequestBody PaymentInput input) {
    return payments.record(restaurant, requireSubject(jwt), id, input);
  }

  @GetMapping("/{id}/payment")
  PageResponse<PaymentRevision> paymentHistory(
      @PathVariable UUID restaurant,
      @PathVariable UUID id,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return payments.history(restaurant, requireSubject(jwt), id, page, size);
  }

  @PostMapping("/{id}/no-show")
  PartnerReservation noShow(
      @PathVariable UUID restaurant,
      @PathVariable UUID id,
      @AuthenticationPrincipal @Nullable Jwt jwt) {
    return service.noShow(restaurant, requireSubject(jwt), id);
  }
}

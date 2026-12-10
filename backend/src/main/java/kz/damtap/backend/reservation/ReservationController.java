package kz.damtap.backend.reservation;

import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import kz.damtap.backend.reservation.ReservationModels.*;
import kz.damtap.backend.security.AdminAccess;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "customerBearer")
@RestController
@RequestMapping("/api")
@Validated
class ReservationController {
  private final ReservationService service;
  private final AdminAccess admin;

  ReservationController(ReservationService service, AdminAccess admin) {
    this.service = service;
    this.admin = admin;
  }

  @GetMapping("/reservations")
  List<ReservationView> list(@AuthenticationPrincipal Jwt customer) {
    return service.listOwned(customer.getSubject());
  }

  @PostMapping("/reservations")
  ResponseEntity<ReservationView> reserve(
      @Valid @RequestBody ReservationInput input, @AuthenticationPrincipal Jwt customer) {
    ReservationView result = service.reserve(input, customer.getSubject());
    return ResponseEntity.created(URI.create("/api/reservations/" + result.id())).body(result);
  }

  @GetMapping("/reservations/{id}")
  ReservationView reservation(@PathVariable UUID id, @AuthenticationPrincipal Jwt customer) {
    return service.reservation(id, customer.getSubject());
  }

  @PostMapping("/reservations/{id}/cancel")
  ReservationView cancel(@PathVariable UUID id, @AuthenticationPrincipal Jwt customer) {
    return service.cancel(id, customer.getSubject());
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "adminKey")
  @PostMapping("/admin/reservations/{id}/pickup")
  ReservationView markPickedUp(
      @PathVariable UUID id, @RequestHeader(value = "X-Admin-Key", required = false) String key) {
    admin.require(key);
    return service.markPickedUp(id);
  }
}

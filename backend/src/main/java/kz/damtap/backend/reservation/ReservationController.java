package kz.damtap.backend.reservation;

import static kz.damtap.backend.security.CustomerSecurity.requireSubject;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import kz.damtap.backend.reservation.ReservationModels.*;
import kz.damtap.backend.security.AdminAccess;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.Nullable;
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
  private final ReservationCommands commands;

  ReservationController(
      ReservationService service, AdminAccess admin, ReservationCommands commands) {
    this.service = service;
    this.admin = admin;
    this.commands = commands;
  }

  @GetMapping("/reservations")
  List<ReservationView> list(@AuthenticationPrincipal @Nullable Jwt customer) {
    return service.listOwned(requireSubject(customer));
  }

  @GetMapping("/v2/reservations")
  ResponseEntity<PageResponse<ReservationView>> page(
      @AuthenticationPrincipal @Nullable Jwt customer,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(service.pageOwned(requireSubject(customer), page, size));
  }

  @PostMapping("/reservations")
  ResponseEntity<ReservationView> reserve(
      @Valid @RequestBody ReservationInput input,
      @AuthenticationPrincipal @Nullable Jwt customer,
      @RequestHeader(value = "Idempotency-Key", required = false)
          @Pattern(regexp = "[A-Za-z0-9_-]{1,64}")
          @Nullable
          String key) {
    ReservationView result = commands.reserve(input, requireSubject(customer), key);
    return ResponseEntity.created(URI.create("/api/reservations/" + result.id())).body(result);
  }

  @GetMapping("/reservations/{id}")
  ReservationView reservation(
      @PathVariable UUID id, @AuthenticationPrincipal @Nullable Jwt customer) {
    return service.reservation(id, requireSubject(customer));
  }

  @PostMapping("/reservations/{id}/cancel")
  ReservationView cancel(@PathVariable UUID id, @AuthenticationPrincipal @Nullable Jwt customer) {
    return service.cancel(id, requireSubject(customer));
  }

  @PostMapping("/reservations/{id}/pickup-code")
  ResponseEntity<PickupCodeView> pickupCode(
      @PathVariable UUID id, @AuthenticationPrincipal @Nullable Jwt customer) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(service.pickupCode(id, requireSubject(customer)));
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "adminKey")
  @PostMapping("/admin/reservations/{id}/pickup")
  ReservationView markPickedUp(
      @PathVariable UUID id,
      @RequestHeader(value = "X-Admin-Key", required = false) @Nullable String key) {
    admin.require(key);
    return service.markPickedUp(id);
  }
}

package kz.damtap.backend.operations;

import static kz.damtap.backend.security.CustomerSecurity.requireSubject;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.UUID;
import kz.damtap.backend.operations.OperationsModels.*;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.format.annotation.DateTimeFormat.ISO;
import org.springframework.lang.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@Validated
@RequestMapping("/api/partner/restaurants/{restaurant}/closeouts")
@io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "customerBearer")
class CloseoutController {
  private final RestaurantOperations operations;

  CloseoutController(RestaurantOperations operations) {
    this.operations = operations;
  }

  @GetMapping("/{day}")
  DayView day(
      @PathVariable UUID restaurant,
      @PathVariable @DateTimeFormat(iso = ISO.DATE) LocalDate day,
      @AuthenticationPrincipal @Nullable Jwt jwt) {
    return operations.day(restaurant, requireSubject(jwt), day);
  }

  @PostMapping("/{day}/confirm")
  DayEvent confirm(
      @PathVariable UUID restaurant,
      @PathVariable @DateTimeFormat(iso = ISO.DATE) LocalDate day,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @RequestBody DayInput input) {
    return operations.confirm(restaurant, requireSubject(jwt), day, input);
  }

  @PostMapping("/{day}/reopen")
  DayEvent reopen(
      @PathVariable UUID restaurant,
      @PathVariable @DateTimeFormat(iso = ISO.DATE) LocalDate day,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @RequestBody DayInput input) {
    return operations.reopen(restaurant, requireSubject(jwt), day, input);
  }

  @PutMapping("/{day}/offers/{offer}/reconciliation")
  CountView reconcile(
      @PathVariable UUID restaurant,
      @PathVariable @DateTimeFormat(iso = ISO.DATE) LocalDate day,
      @PathVariable @Size(max = 36) String offer,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @RequestBody CountInput input) {
    return operations.reconcile(restaurant, requireSubject(jwt), day, offer, input);
  }
}

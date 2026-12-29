package kz.damtap.backend.administration;

import static kz.damtap.backend.security.CustomerSecurity.requireToken;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;
import kz.damtap.backend.administration.AdminDirectory.Filter;
import kz.damtap.backend.administration.AdminDirectory.Section;
import kz.damtap.backend.partner.PartnerApplicationService;
import kz.damtap.backend.reservation.ReservationSupport;
import kz.damtap.backend.restaurant.RestaurantService;
import kz.damtap.backend.security.PlatformAccess;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.http.HttpStatus;
import org.springframework.lang.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/administration")
@Validated
class AdministrationController {
  private final AdminDirectory directory;
  private final PartnerApplicationService applications;
  private final RestaurantService restaurants;
  private final PlatformAccess accounts;
  private final ReservationSupport support;

  AdministrationController(
      AdminDirectory directory,
      PartnerApplicationService applications,
      RestaurantService restaurants,
      PlatformAccess accounts,
      ReservationSupport support) {
    this.directory = directory;
    this.applications = applications;
    this.restaurants = restaurants;
    this.accounts = accounts;
    this.support = support;
  }

  @GetMapping("/overview")
  Map<String, Object> overview(@AuthenticationPrincipal @Nullable Jwt jwt) {
    return directory.overview(requireToken(jwt).getSubject());
  }

  @GetMapping("/directory/{section}")
  PageResponse<Map<String, Object>> page(
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @PathVariable Section section,
      @RequestParam(defaultValue = "") @Size(max = 254) String q,
      @RequestParam(defaultValue = "") @Size(max = 40) String status,
      @RequestParam(required = false) @Nullable UUID restaurantId,
      @RequestParam(defaultValue = "") @Size(max = 200) String customerId,
      @RequestParam(required = false) @Nullable OffsetDateTime from,
      @RequestParam(required = false) @Nullable OffsetDateTime to,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return directory.page(
        requireToken(jwt).getSubject(),
        section,
        new Filter(q, status, restaurantId, customerId, from, to, page, size));
  }

  @GetMapping("/directory/{section}/{id}")
  Map<String, Object> detail(
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @PathVariable Section section,
      @PathVariable UUID id) {
    return directory.detail(requireToken(jwt).getSubject(), section, id);
  }

  record Reason(@NotBlank @Size(max = 1000) String reason) {}

  @PostMapping("/partner-applications/{id}/reject")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void reject(
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @PathVariable UUID id,
      @Valid @RequestBody Reason input) {
    applications.reject(id, requireToken(jwt).getSubject(), input.reason().strip());
  }

  @PostMapping("/restaurants/{id}/suspend")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void suspendRestaurant(
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @PathVariable UUID id,
      @Valid @RequestBody Reason input) {
    restaurants.changeAvailability(
        requireToken(jwt).getSubject(), id, true, input.reason().strip());
  }

  @PostMapping("/restaurants/{id}/restore")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void restoreRestaurant(@AuthenticationPrincipal @Nullable Jwt jwt, @PathVariable UUID id) {
    restaurants.changeAvailability(requireToken(jwt).getSubject(), id, false, null);
  }

  @PostMapping("/users/{id}/suspend")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void suspendUser(
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @PathVariable UUID id,
      @Valid @RequestBody Reason input) {
    accounts.change(requireToken(jwt).getSubject(), id, true, input.reason().strip());
  }

  @PostMapping("/users/{id}/restore")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void restoreUser(@AuthenticationPrincipal @Nullable Jwt jwt, @PathVariable UUID id) {
    accounts.change(requireToken(jwt).getSubject(), id, false, null);
  }

  @PostMapping("/reservations/{id}/{operation}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void support(
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @PathVariable UUID id,
      @PathVariable ReservationSupport.Operation operation,
      @Valid @RequestBody Reason input) {
    support.record(requireToken(jwt).getSubject(), id, operation, input.reason().strip());
  }
}

package kz.damtap.backend.restaurant;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import kz.damtap.backend.restaurant.RestaurantModels.*;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@Validated
@RequestMapping("/api/partner/restaurants")
@io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "customerBearer")
class RestaurantController {
  private final RestaurantService service;

  RestaurantController(RestaurantService service) {
    this.service = service;
  }

  @GetMapping
  ResponseEntity<PageResponse<RestaurantView>> list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(service.list(jwt.getSubject(), page, size));
  }

  @GetMapping("/{restaurant}/members")
  ResponseEntity<PageResponse<MemberView>> members(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(service.members(restaurant, jwt.getSubject(), page, size));
  }

  @PostMapping("/{restaurant}/members")
  MemberView add(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal Jwt jwt,
      @Valid @RequestBody MemberInput input) {
    return service.addStaff(restaurant, jwt.getSubject(), input);
  }

  @PostMapping("/{restaurant}/members/revoke")
  ResponseEntity<Void> revoke(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal Jwt jwt,
      @Valid @RequestBody MemberInput input) {
    service.removeStaff(restaurant, jwt.getSubject(), input.subject());
    return ResponseEntity.noContent().build();
  }

  @GetMapping("/{restaurant}/locations")
  ResponseEntity<PageResponse<LocationView>> locations(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(service.locations(restaurant, jwt.getSubject(), page, size));
  }

  @PostMapping("/{restaurant}/locations")
  ResponseEntity<LocationView> createLocation(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal Jwt jwt,
      @Valid @RequestBody LocationInput input) {
    return ResponseEntity.status(201)
        .body(service.saveLocation(restaurant, jwt.getSubject(), null, input));
  }

  @PutMapping("/{restaurant}/locations/{id}")
  LocationView updateLocation(
      @PathVariable UUID restaurant,
      @PathVariable UUID id,
      @AuthenticationPrincipal Jwt jwt,
      @Valid @RequestBody LocationInput input) {
    return service.saveLocation(restaurant, jwt.getSubject(), id, input);
  }
}

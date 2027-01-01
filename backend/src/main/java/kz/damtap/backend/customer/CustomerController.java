package kz.damtap.backend.customer;

import static kz.damtap.backend.customer.CustomerModels.*;
import static kz.damtap.backend.security.CustomerSecurity.requireSubject;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.util.List;
import java.util.UUID;
import kz.damtap.backend.offer.OfferModels.OfferView;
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
@RequestMapping("/api/customer")
@Validated
class CustomerController {
  private final CustomerProfile profile;

  private final CustomerRestaurants restaurants;
  private final NotificationInbox inbox;

  CustomerController(
      CustomerProfile profile, CustomerRestaurants restaurants, NotificationInbox inbox) {
    this.profile = profile;
    this.restaurants = restaurants;
    this.inbox = inbox;
  }

  record Selection(@NotNull Boolean selected) {}

  record MarkAll(@NotNull @Positive Long through) {}

  @GetMapping("/profile")
  ResponseEntity<Profile> profile(@AuthenticationPrincipal @Nullable Jwt token) {
    return privateResponse(profile.profile(requireSubject(token)));
  }

  @PostMapping("/preferences")
  ResponseEntity<Preferences> preferences(
      @AuthenticationPrincipal @Nullable Jwt token, @Valid @RequestBody Preferences input) {
    return privateResponse(profile.savePreferences(requireSubject(token), input));
  }

  @PostMapping("/favorites")
  ResponseEntity<List<String>> favorite(
      @AuthenticationPrincipal @Nullable Jwt token, @Valid @RequestBody Favorite input) {
    return privateResponse(profile.setFavorite(requireSubject(token), input));
  }

  @PostMapping("/favorites/import")
  ResponseEntity<List<String>> importFavorites(
      @AuthenticationPrincipal @Nullable Jwt token, @Valid @RequestBody FavoriteImport input) {
    return privateResponse(profile.importFavorites(requireSubject(token), input));
  }

  @GetMapping("/following")
  ResponseEntity<PageResponse<CustomerRestaurants.Restaurant>> followed(
      @AuthenticationPrincipal @Nullable Jwt token,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page) {
    return privateResponse(restaurants.followed(requireSubject(token), page, 20));
  }

  @GetMapping("/following/{id}")
  ResponseEntity<CustomerRestaurants.Following> following(
      @AuthenticationPrincipal @Nullable Jwt token, @PathVariable UUID id) {
    return privateResponse(restaurants.following(requireSubject(token), id));
  }

  @PostMapping("/following/{id}")
  ResponseEntity<CustomerRestaurants.Following> follow(
      @AuthenticationPrincipal @Nullable Jwt token,
      @PathVariable UUID id,
      @Valid @RequestBody Selection input) {
    return privateResponse(restaurants.setFollowing(requireSubject(token), id, input.selected()));
  }

  @GetMapping("/recommendations")
  ResponseEntity<List<OfferView>> recommendations(@AuthenticationPrincipal @Nullable Jwt token) {
    return privateResponse(restaurants.recommended(requireSubject(token)));
  }

  @GetMapping("/notifications")
  ResponseEntity<NotificationInbox.Page> notifications(
      @AuthenticationPrincipal @Nullable Jwt token,
      @RequestParam(defaultValue = "9223372036854775807") @Positive long before,
      @RequestParam(defaultValue = "20") @Min(1) @Max(50) int size) {
    return privateResponse(inbox.page(requireSubject(token), before, size));
  }

  @GetMapping("/notifications/unread")
  ResponseEntity<NotificationInbox.Unread> unread(@AuthenticationPrincipal @Nullable Jwt token) {
    return privateResponse(inbox.unread(requireSubject(token)));
  }

  @PostMapping("/notifications/{id}/read")
  ResponseEntity<NotificationInbox.Unread> setRead(
      @AuthenticationPrincipal @Nullable Jwt token,
      @PathVariable @Positive long id,
      @Valid @RequestBody Selection input) {
    return privateResponse(inbox.setRead(requireSubject(token), id, input.selected()));
  }

  @PostMapping("/notifications/read-all")
  ResponseEntity<NotificationInbox.Unread> markAll(
      @AuthenticationPrincipal @Nullable Jwt token, @Valid @RequestBody MarkAll input) {
    return privateResponse(inbox.markAll(requireSubject(token), input.through()));
  }

  private static <T> ResponseEntity<T> privateResponse(T value) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value);
  }
}

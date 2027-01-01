package kz.damtap.backend.customer;

import static kz.damtap.backend.customer.CustomerModels.*;
import static kz.damtap.backend.security.CustomerSecurity.requireSubject;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "customerBearer")
@RestController
@RequestMapping("/api/customer")
class CustomerController {
  private final CustomerProfile profile;

  CustomerController(CustomerProfile profile) {
    this.profile = profile;
  }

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

  private static <T> ResponseEntity<T> privateResponse(T value) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value);
  }
}

package kz.damtap.backend.offer;

import static kz.damtap.backend.security.CustomerSecurity.requireSubject;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import kz.damtap.backend.offer.OfferModels.OfferPriceHistoryView;
import kz.damtap.backend.offer.PartnerOfferModels.*;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@Validated
@RequestMapping("/api/partner/restaurants/{restaurant}/offers")
@io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "customerBearer")
class PartnerOfferController {
  private final PartnerOfferService service;

  PartnerOfferController(PartnerOfferService service) {
    this.service = service;
  }

  @GetMapping
  PageResponse<ManagedOffer> list(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @RequestParam(required = false) @Nullable UUID locationId,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.list(restaurant, requireSubject(jwt), locationId, page, size);
  }

  @PostMapping
  ResponseEntity<ManagedOffer> create(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @RequestBody DraftInput input) {
    return ResponseEntity.status(201).body(service.create(restaurant, requireSubject(jwt), input));
  }

  @PutMapping("/{id}")
  ManagedOffer edit(
      @PathVariable UUID restaurant,
      @PathVariable @Size(max = 36) String id,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @RequestBody DraftInput input) {
    return service.edit(restaurant, requireSubject(jwt), id, input);
  }

  @PutMapping("/{id}/photo")
  ManagedOffer replacePhoto(
      @PathVariable UUID restaurant,
      @PathVariable @Size(max = 36) String id,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @RequestBody PhotoInput input) {
    return service.replacePhoto(restaurant, requireSubject(jwt), id, input);
  }

  @PostMapping("/{id}/publish")
  ManagedOffer publish(
      @PathVariable UUID restaurant,
      @PathVariable @Size(max = 36) String id,
      @AuthenticationPrincipal @Nullable Jwt jwt) {
    return service.publish(restaurant, requireSubject(jwt), id);
  }

  @PostMapping("/{id}/withdraw")
  ManagedOffer withdraw(
      @PathVariable UUID restaurant,
      @PathVariable @Size(max = 36) String id,
      @AuthenticationPrincipal @Nullable Jwt jwt) {
    return service.withdraw(restaurant, requireSubject(jwt), id);
  }

  @PostMapping("/{id}/stock")
  ManagedOffer stock(
      @PathVariable UUID restaurant,
      @PathVariable @Size(max = 36) String id,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @RequestBody StockInput input) {
    return service.stock(restaurant, requireSubject(jwt), id, input);
  }

  @PostMapping("/{id}/pricing")
  ManagedOffer pricing(
      @PathVariable UUID restaurant,
      @PathVariable @Size(max = 36) String id,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @RequestBody ManagedPriceInput input) {
    return service.price(restaurant, requireSubject(jwt), id, input);
  }

  @GetMapping("/{id}/price-history")
  PageResponse<OfferPriceHistoryView> history(
      @PathVariable UUID restaurant,
      @PathVariable @Size(max = 36) String id,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.history(restaurant, requireSubject(jwt), id, page, size);
  }
}

package kz.damtap.backend.offer;

import static kz.damtap.backend.shared.BusinessErrors.error;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.util.List;
import kz.damtap.backend.offer.OfferModels.*;
import kz.damtap.backend.security.AdminAccess;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.Nullable;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@Validated
class OfferController {
  private final OfferService service;
  private final AdminAccess admin;

  OfferController(OfferService service, AdminAccess admin) {
    this.service = service;
    this.admin = admin;
  }

  @GetMapping("/offers")
  List<OfferView> offers(
      @RequestParam(defaultValue = "") @Size(max = 200) String q,
      @RequestParam(defaultValue = "all") String category,
      @RequestParam(defaultValue = "recommended") String sort) {
    return service.offers(q, category, sort);
  }

  @GetMapping(value = "/v2/offers", params = "view=home")
  CataloguePage home() {
    return service.home();
  }

  @GetMapping("/v2/offers")
  CataloguePage page(
      @RequestParam(defaultValue = "") @Size(max = 200) String q,
      @RequestParam(defaultValue = "all") String category,
      @RequestParam(defaultValue = "recommended") String sort,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
      @RequestParam(defaultValue = "") @Size(max = 100) String district,
      @RequestParam(defaultValue = "0") @Min(0) @Max(1000000) int minPrice,
      @RequestParam(defaultValue = "false") boolean availableNow,
      @RequestParam(defaultValue = "1000000") @Min(0) @Max(1000000) int maxPrice,
      @RequestParam(defaultValue = "false") boolean soon,
      @RequestParam(defaultValue = "") @Size(max = 100) List<@Size(max = 36) String> ids,
      @RequestParam(defaultValue = "false") boolean includeUnavailable,
      @RequestParam(defaultValue = "false") boolean nearby,
      @RequestParam(defaultValue = "3") int radiusKm,
      @RequestHeader(value = "X-User-Latitude", required = false)
          @jakarta.validation.constraints.DecimalMin("-90")
          @jakarta.validation.constraints.DecimalMax("90")
          @Nullable
          Double latitude,
      @RequestHeader(value = "X-User-Longitude", required = false)
          @jakarta.validation.constraints.DecimalMin("-180")
          @jakarta.validation.constraints.DecimalMax("180")
          @Nullable
          Double longitude) {
    if (minPrice > maxPrice)
      throw error(HttpStatus.BAD_REQUEST, "Минимальная цена превышает максимальную");
    if (!java.util.Set.of(1, 3, 5).contains(radiusKm))
      throw error(HttpStatus.BAD_REQUEST, "Выберите радиус 1, 3 или 5 км");
    GeoPoint origin = visitorOrigin(nearby, latitude, longitude);
    if (sort.equals("distance") && origin == null)
      throw error(HttpStatus.BAD_REQUEST, "Сортировка по расстоянию требует геолокацию");
    return service.page(
        q,
        category,
        sort,
        page,
        size,
        new CatalogueFilters(
            district,
            minPrice,
            maxPrice,
            soon,
            availableNow,
            ids,
            includeUnavailable,
            origin,
            radiusKm));
  }

  @Nullable
  private static GeoPoint visitorOrigin(
      boolean nearby, @Nullable Double latitude, @Nullable Double longitude) {
    if (!nearby) return null;
    if (latitude == null || longitude == null)
      throw error(HttpStatus.BAD_REQUEST, "Разрешите геолокацию для поиска рядом");
    try {
      return new GeoPoint(latitude, longitude);
    } catch (IllegalArgumentException invalid) {
      throw new org.springframework.web.server.ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Некорректные координаты", invalid);
    }
  }

  @GetMapping("/offers/{id}")
  OfferView offer(@PathVariable String id) {
    return service.offer(id);
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "adminKey")
  @PostMapping("/admin/offers")
  ResponseEntity<OfferView> createOffer(
      @Valid @RequestBody OfferInput input,
      @RequestHeader(value = "X-Admin-Key", required = false) @Nullable String key) {
    admin.require(key);
    OfferView result = service.createOffer(input);
    return ResponseEntity.created(URI.create("/api/offers/" + result.id())).body(result);
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "adminKey")
  @PostMapping("/admin/offers/{id}/pricing")
  OfferView updatePricing(
      @PathVariable String id,
      @Valid @RequestBody OfferPriceUpdate input,
      @RequestHeader(value = "X-Admin-Key", required = false) @Nullable String key) {
    admin.require(key);
    return service.updatePricing(id, input);
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "adminKey")
  @GetMapping("/admin/offers/{id}/price-history")
  List<OfferPriceHistoryView> priceHistory(
      @PathVariable String id,
      @RequestHeader(value = "X-Admin-Key", required = false) @Nullable String key) {
    admin.require(key);
    return service.priceHistory(id);
  }
}

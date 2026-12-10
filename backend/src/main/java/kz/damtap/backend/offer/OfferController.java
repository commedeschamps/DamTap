package kz.damtap.backend.offer;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.util.List;
import kz.damtap.backend.offer.OfferModels.*;
import kz.damtap.backend.security.AdminAccess;
import org.springframework.http.ResponseEntity;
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

  @GetMapping("/v2/offers")
  CataloguePage page(
      @RequestParam(defaultValue = "") @Size(max = 200) String q,
      @RequestParam(defaultValue = "all") String category,
      @RequestParam(defaultValue = "recommended") String sort,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
      @RequestParam(defaultValue = "") @Size(max = 100) String district,
      @RequestParam(defaultValue = "1000000") @Min(0) @Max(1000000) int maxPrice,
      @RequestParam(defaultValue = "false") boolean soon,
      @RequestParam(defaultValue = "") @Size(max = 100) List<@Size(max = 36) String> ids,
      @RequestParam(defaultValue = "false") boolean includeUnavailable) {
    return service.page(
        q,
        category,
        sort,
        page,
        size,
        new CatalogueFilters(district, maxPrice, soon, ids, includeUnavailable));
  }

  @GetMapping("/offers/{id}")
  OfferView offer(@PathVariable String id) {
    return service.offer(id);
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "adminKey")
  @PostMapping("/admin/offers")
  ResponseEntity<OfferView> createOffer(
      @Valid @RequestBody OfferInput input,
      @RequestHeader(value = "X-Admin-Key", required = false) String key) {
    admin.require(key);
    OfferView result = service.createOffer(input);
    return ResponseEntity.created(URI.create("/api/offers/" + result.id())).body(result);
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "adminKey")
  @PostMapping("/admin/offers/{id}/pricing")
  OfferView updatePricing(
      @PathVariable String id,
      @Valid @RequestBody OfferPriceUpdate input,
      @RequestHeader(value = "X-Admin-Key", required = false) String key) {
    admin.require(key);
    return service.updatePricing(id, input);
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "adminKey")
  @GetMapping("/admin/offers/{id}/price-history")
  List<OfferPriceHistoryView> priceHistory(
      @PathVariable String id, @RequestHeader(value = "X-Admin-Key", required = false) String key) {
    admin.require(key);
    return service.priceHistory(id);
  }
}

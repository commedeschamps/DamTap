package kz.damtap.backend.customer;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import java.util.UUID;
import kz.damtap.backend.offer.OfferModels.OfferView;
import kz.damtap.backend.offer.OfferService;
import kz.damtap.backend.restaurant.RestaurantModels.LocationView;
import kz.damtap.backend.restaurant.RestaurantService;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/restaurants")
@Validated
class PublicRestaurantController {
  private final RestaurantService restaurants;
  private final OfferService offers;

  PublicRestaurantController(RestaurantService restaurants, OfferService offers) {
    this.restaurants = restaurants;
    this.offers = offers;
  }

  record Restaurant(
      UUID id,
      String name,
      PageResponse<LocationView> locations,
      PageResponse<OfferView> offers,
      List<String> photos) {}

  @GetMapping("/{id}")
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Restaurant restaurant(
      @PathVariable UUID id,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int locationPage) {
    return new Restaurant(
        id,
        restaurants.publicName(id),
        restaurants.publicLocations(id, locationPage, 12),
        offers.restaurantOffers(id, page, 12),
        offers.restaurantPhotos(id));
  }
}

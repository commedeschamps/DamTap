package kz.damtap.backend.offer;

import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import kz.damtap.backend.offer.PartnerOfferModels.DraftInput;
import kz.damtap.backend.restaurant.RestaurantModels.LocationView;
import org.springframework.lang.Nullable;

public final class OfferModels {
  private OfferModels() {}

  static void requirePriceRange(int price, int minimumPrice, int retailPrice) {
    if (price < 1
        || price > 1_000_000
        || price > retailPrice
        || minimumPrice < 1
        || minimumPrice > price) {
      throw new IllegalArgumentException("Invalid offer pricing bounds");
    }
  }

  static OfferInput fromDraft(DraftInput input, LocationView location) {
    return new OfferInput(
        input.title(),
        location.name(),
        input.category(),
        location.district(),
        location.address(),
        input.image(),
        0.0,
        input.price(),
        input.oldPrice(),
        input.endsAt(),
        input.pickupStartsAt(),
        input.pickupInstructions(),
        input.quantity(),
        input.allergens(),
        input.minimumPrice(),
        location.latitude(),
        location.longitude(),
        input.safeUntil());
  }

  public record OfferInput(
      @NotBlank @Size(max = 160) String title,
      @NotBlank @Size(max = 120) String venue,
      @NotNull @Pattern(regexp = "ready|bakery|fruits|dairy|meat|groceries|drinks") String category,
      @NotBlank @Size(max = 100) String district,
      @NotBlank @Size(max = 240) String address,
      @NotNull
          @Pattern(regexp = "/images/(?:food/)?[a-zA-Z0-9_-][a-zA-Z0-9._-]*\\.(webp|png|jpe?g)")
          String image,
      @NotNull @DecimalMin("0") @DecimalMax("1000") Double distanceKm,
      @NotNull @Min(1) @Max(1_000_000) Integer price,
      @NotNull @Min(1) @Max(1_000_000) Integer oldPrice,
      @NotNull Instant endsAt,
      @NotNull Instant pickupStartsAt,
      @NotBlank @Size(max = 1000) String pickupInstructions,
      @NotNull @Min(0) @Max(10000) Integer quantityLeft,
      @NotNull @Size(max = 20) List<@NotBlank @Size(max = 80) String> allergens,
      @Min(1) @Max(1_000_000) @Nullable Integer minimumPrice,
      @DecimalMin("-90") @DecimalMax("90") @Nullable Double latitude,
      @DecimalMin("-180") @DecimalMax("180") @Nullable Double longitude,
      @Nullable Instant safeUntil) {
    public OfferInput {
      // Preserve nulls for Bean Validation while preventing caller-owned list mutations.
      allergens =
          allergens == null
              ? null
              : java.util.Collections.unmodifiableList(new java.util.ArrayList<>(allergens));
    }

    public OfferInput(
        String title,
        String venue,
        String category,
        String district,
        String address,
        String image,
        Double distanceKm,
        Integer price,
        Integer oldPrice,
        Instant endsAt,
        Instant pickupStartsAt,
        String pickupInstructions,
        Integer quantityLeft,
        List<String> allergens,
        Integer minimumPrice,
        Double latitude,
        Double longitude) {
      this(
          title,
          venue,
          category,
          district,
          address,
          image,
          distanceKm,
          price,
          oldPrice,
          endsAt,
          pickupStartsAt,
          pickupInstructions,
          quantityLeft,
          allergens,
          minimumPrice,
          latitude,
          longitude,
          null);
    }

    int validatedMinimumPrice() {
      int effectiveMinimum = minimumPrice == null ? price : minimumPrice;
      requirePriceRange(price, effectiveMinimum, oldPrice);
      var safetyDeadline = safeUntil;
      if (oldPrice > 1_000_000
          || quantityLeft < 0
          || quantityLeft > 10_000
          || !pickupStartsAt.isBefore(endsAt)
          || (safetyDeadline != null && safetyDeadline.isBefore(endsAt))) {
        throw new IllegalArgumentException("Invalid offer price, inventory or pickup window");
      }
      return effectiveMinimum;
    }

    @com.fasterxml.jackson.annotation.JsonIgnore
    @AssertTrue(message = "Укажите обе координаты заведения")
    public boolean isLocationValid() {
      var lat = latitude;
      var lng = longitude;
      return lat == null && lng == null
          || lat != null && lng != null && Double.isFinite(lat) && Double.isFinite(lng);
    }

    public OfferInput(
        String title,
        String venue,
        String category,
        String district,
        String address,
        String image,
        Double distanceKm,
        Integer price,
        Integer oldPrice,
        Instant endsAt,
        Instant pickupStartsAt,
        String pickupInstructions,
        Integer quantityLeft,
        List<String> allergens,
        Integer minimumPrice) {
      this(
          title,
          venue,
          category,
          district,
          address,
          image,
          distanceKm,
          price,
          oldPrice,
          endsAt,
          pickupStartsAt,
          pickupInstructions,
          quantityLeft,
          allergens,
          minimumPrice,
          null,
          null);
    }

    public OfferInput(
        String title,
        String venue,
        String category,
        String district,
        String address,
        String image,
        Double distanceKm,
        Integer price,
        Integer oldPrice,
        Instant endsAt,
        Instant pickupStartsAt,
        String pickupInstructions,
        Integer quantityLeft,
        List<String> allergens) {
      this(
          title,
          venue,
          category,
          district,
          address,
          image,
          distanceKm,
          price,
          oldPrice,
          endsAt,
          pickupStartsAt,
          pickupInstructions,
          quantityLeft,
          allergens,
          null);
    }
  }

  public record CataloguePage(
      List<OfferView> items,
      int page,
      int size,
      long totalElements,
      java.util.Map<String, Long> categoryCounts,
      List<String> districts,
      PriceBounds priceBounds,
      long withoutCoordinates) {
    public CataloguePage {
      items = List.copyOf(items);
      categoryCounts = java.util.Map.copyOf(categoryCounts);
      districts = List.copyOf(districts);
    }
  }

  public record PriceBounds(Integer min, Integer max) {}

  // Field names and string IDs match data/offers.ts in the existing frontend.
  public record OfferView(
      String id,
      String title,
      String venue,
      String category,
      String district,
      String address,
      String image,
      double distanceKm,
      int price,
      int oldPrice,
      Instant endsAt,
      Instant pickupStartsAt,
      String pickupInstructions,
      int quantityLeft,
      List<String> allergens,
      @Nullable Double userDistanceKm,
      boolean dynamicPricing,
      @Nullable Instant safeUntil,
      boolean managed,
      @Nullable UUID restaurantId) {
    public OfferView {
      allergens = List.copyOf(allergens);
    }

    public OfferView(
        String id,
        String title,
        String venue,
        String category,
        String district,
        String address,
        String image,
        double distanceKm,
        int price,
        int oldPrice,
        Instant endsAt,
        Instant pickupStartsAt,
        String pickupInstructions,
        int quantityLeft,
        List<String> allergens,
        @Nullable Double userDistanceKm,
        boolean dynamicPricing) {
      this(
          id,
          title,
          venue,
          category,
          district,
          address,
          image,
          distanceKm,
          price,
          oldPrice,
          endsAt,
          pickupStartsAt,
          pickupInstructions,
          quantityLeft,
          allergens,
          userDistanceKm,
          dynamicPricing,
          null,
          false,
          null);
    }

    public OfferView(
        String id,
        String title,
        String venue,
        String category,
        String district,
        String address,
        String image,
        double distanceKm,
        int price,
        int oldPrice,
        Instant endsAt,
        Instant pickupStartsAt,
        String pickupInstructions,
        int quantityLeft,
        List<String> allergens) {
      this(
          id,
          title,
          venue,
          category,
          district,
          address,
          image,
          distanceKm,
          price,
          oldPrice,
          endsAt,
          pickupStartsAt,
          pickupInstructions,
          quantityLeft,
          allergens,
          null,
          false);
    }

    static OfferView from(Offer offer, int effectivePrice, String strategy) {
      return from(offer, effectivePrice, strategy, null);
    }

    static OfferView from(
        Offer offer, int effectivePrice, String strategy, @Nullable GeoPoint origin) {
      var latitude = offer.latitude();
      var longitude = offer.longitude();
      return new OfferView(
          offer.id(),
          offer.title(),
          offer.venue(),
          offer.category(),
          offer.district(),
          offer.address(),
          offer.image(),
          offer.distanceKm(),
          effectivePrice,
          offer.oldPrice(),
          offer.endsAt(),
          offer.pickupStartsAt(),
          offer.pickupInstructions(),
          offer.quantityLeft(),
          List.copyOf(offer.allergens()),
          origin == null || latitude == null || longitude == null
              ? null
              : origin.distanceTo(latitude, longitude),
          "dynamic-markdown-v1".equals(strategy) && offer.effectiveMinimumPrice() < offer.price(),
          offer.safeUntil(),
          offer.restaurantId() != null,
          offer.restaurantId());
    }
  }

  public record OfferPriceUpdate(
      @NotNull @Min(1) @Max(1_000_000) Integer price,
      @Min(1) @Max(1_000_000) @Nullable Integer minimumPrice,
      @NotBlank @Size(max = 200) String reason) {}

  public record OfferPriceHistoryView(
      java.util.UUID id,
      String offerId,
      int previousPrice,
      int newPrice,
      int previousMinimumPrice,
      int newMinimumPrice,
      String strategy,
      String reason,
      Instant recordedAt) {
    static OfferPriceHistoryView from(OfferPriceHistory entry) {
      return new OfferPriceHistoryView(
          entry.id(),
          entry.offerId(),
          entry.previousPrice(),
          entry.newPrice(),
          entry.previousMinimumPrice(),
          entry.newMinimumPrice(),
          entry.strategy(),
          entry.reason(),
          entry.recordedAt());
    }
  }
}

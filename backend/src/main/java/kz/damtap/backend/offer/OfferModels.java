package kz.damtap.backend.offer;

import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;

public final class OfferModels {
  private OfferModels() {}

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
      @Min(1) @Max(1_000_000) Integer minimumPrice) {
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
      List<String> districts) {
    public CataloguePage {
      items = List.copyOf(items);
      categoryCounts = java.util.Map.copyOf(categoryCounts);
      districts = List.copyOf(districts);
    }
  }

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
      List<String> allergens) {
    public OfferView {
      allergens = List.copyOf(allergens);
    }

    static OfferView from(Offer offer, int effectivePrice) {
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
          List.copyOf(offer.allergens()));
    }
  }

  public record OfferPriceUpdate(
      @NotNull @Min(1) @Max(1_000_000) Integer price,
      @Min(1) @Max(1_000_000) Integer minimumPrice,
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

package kz.damtap.backend.offer;

import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import kz.damtap.backend.pricing.PricingMode;
import kz.damtap.backend.pricing.PricingPriority;
import org.springframework.lang.Nullable;

public final class PartnerOfferModels {
  private PartnerOfferModels() {}

  public record DraftInput(
      @NotNull UUID locationId,
      @NotBlank @Size(max = 160) String title,
      @NotNull @Pattern(regexp = "ready|bakery|fruits|dairy|meat|groceries|drinks") String category,
      @NotNull @Pattern(regexp = OfferPhotos.STATIC_PATH + "|" + OfferPhotos.PATH) String image,
      @NotNull @Min(1) @Max(1_000_000) Integer price,
      @NotNull @Min(1) @Max(1_000_000) Integer oldPrice,
      @Min(1) @Max(1_000_000) @Nullable Integer minimumPrice,
      @NotNull @Min(0) @Max(10000) Integer quantity,
      @NotNull Instant pickupStartsAt,
      @NotNull Instant endsAt,
      @NotBlank @Size(max = 1000) String pickupInstructions,
      @NotNull @Size(max = 20) List<@NotBlank @Size(max = 80) String> allergens,
      @NotNull PricingMode pricingMode,
      @Nullable Instant safeUntil,
      @Nullable PricingPriority pricingPriority) {
    public DraftInput {
      // Leave invalid lists intact for Bean Validation.
      allergens =
          allergens == null ? null : Collections.unmodifiableList(new ArrayList<>(allergens));
    }

    public DraftInput(
        UUID locationId,
        String title,
        String category,
        String image,
        Integer price,
        Integer oldPrice,
        Integer minimumPrice,
        Integer quantity,
        Instant pickupStartsAt,
        Instant endsAt,
        String pickupInstructions,
        List<String> allergens,
        PricingMode pricingMode,
        Instant safeUntil) {
      this(
          locationId,
          title,
          category,
          image,
          price,
          oldPrice,
          minimumPrice,
          quantity,
          pickupStartsAt,
          endsAt,
          pickupInstructions,
          allergens,
          pricingMode,
          safeUntil,
          null);
    }

    public DraftInput(
        UUID locationId,
        String title,
        String category,
        String image,
        Integer price,
        Integer oldPrice,
        Integer minimumPrice,
        Integer quantity,
        Instant pickupStartsAt,
        Instant endsAt,
        String pickupInstructions,
        List<String> allergens,
        PricingMode pricingMode) {
      this(
          locationId,
          title,
          category,
          image,
          price,
          oldPrice,
          minimumPrice,
          quantity,
          pickupStartsAt,
          endsAt,
          pickupInstructions,
          allergens,
          pricingMode,
          null);
    }
  }

  public record PhotoInput(@NotNull @Pattern(regexp = OfferPhotos.PATH) String image) {}

  public record StockInput(
      @NotNull @Min(-10000) @Max(10000) Integer adjustment,
      @Nullable @Size(max = 200) String reason) {
    public StockInput {
      if (reason != null) {
        reason = reason.strip();
        if (reason.isEmpty()) reason = null;
      }
    }
  }

  public record ManagedPriceInput(
      @NotNull @Min(1) @Max(1_000_000) Integer price,
      @Min(1) @Max(1_000_000) @Nullable Integer minimumPrice,
      @NotBlank @Size(max = 200) String reason,
      @Nullable PricingMode pricingMode,
      @Nullable PricingPriority pricingPriority) {
    public ManagedPriceInput(
        Integer price, Integer minimumPrice, String reason, @Nullable PricingMode pricingMode) {
      this(price, minimumPrice, reason, pricingMode, null);
    }
  }

  public record PublicationSnapshot(
      @Nullable Instant publishedAt,
      @Nullable Integer allocatedPortions,
      @Nullable PricingMode pricingMode) {}

  public record ManagedOffer(
      OfferModels.OfferView offer,
      @Nullable UUID locationId,
      String status,
      int basePrice,
      int minimumPrice,
      PricingMode pricingMode,
      PricingPriority pricingPriority,
      PublicationSnapshot publication) {}
}

package kz.damtap.backend.offer;

import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import kz.damtap.backend.pricing.PricingMode;
import org.springframework.lang.Nullable;

public final class PartnerOfferModels {
  private PartnerOfferModels() {}

  public record DraftInput(
      @NotNull UUID locationId,
      @NotBlank @Size(max = 160) String title,
      @NotNull @Pattern(regexp = "ready|bakery|fruits|dairy|meat|groceries|drinks") String category,
      @NotNull
          @Pattern(regexp = "/images/(?:food/)?[a-zA-Z0-9_-][a-zA-Z0-9._-]*[.](webp|png|jpe?g)")
          String image,
      @NotNull @Min(1) @Max(1_000_000) Integer price,
      @NotNull @Min(1) @Max(1_000_000) Integer oldPrice,
      @Min(1) @Max(1_000_000) @Nullable Integer minimumPrice,
      @NotNull @Min(0) @Max(10000) Integer quantity,
      @NotNull Instant pickupStartsAt,
      @NotNull Instant endsAt,
      @NotBlank @Size(max = 1000) String pickupInstructions,
      @NotNull @Size(max = 20) List<@NotBlank @Size(max = 80) String> allergens,
      @NotNull PricingMode pricingMode) {
    public DraftInput {
      // Leave invalid lists intact for Bean Validation.
      allergens =
          allergens == null ? null : Collections.unmodifiableList(new ArrayList<>(allergens));
    }
  }

  public record StockInput(@NotNull @Min(-10000) @Max(10000) Integer adjustment) {}

  public record ManagedPriceInput(
      @NotNull @Min(1) @Max(1_000_000) Integer price,
      @Min(1) @Max(1_000_000) @Nullable Integer minimumPrice,
      @NotBlank @Size(max = 200) String reason,
      @Nullable PricingMode pricingMode) {}

  public record ManagedOffer(
      OfferModels.OfferView offer,
      @Nullable UUID locationId,
      String status,
      int basePrice,
      int minimumPrice,
      PricingMode pricingMode) {}
}

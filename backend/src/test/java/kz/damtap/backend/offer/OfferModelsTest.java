package kz.damtap.backend.offer;

import static org.assertj.core.api.Assertions.*;

import jakarta.validation.Validation;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;

class OfferModelsTest {
  private OfferModels.OfferInput input(List<String> allergens) {
    Instant now = Instant.parse("2026-12-07T00:00:00Z");
    return new OfferModels.OfferInput(
        "Title",
        "Venue",
        "ready",
        "District",
        "Address",
        "/images/test.webp",
        1.0,
        750,
        1500,
        now.plusSeconds(3600),
        now,
        "Pickup",
        3,
        allergens);
  }

  @Test
  void requestAndResponseAllergensCannotBeMutatedThroughAliases() {
    var source = new ArrayList<>(List.of("Milk"));
    var request = input(source);
    source.add("Nuts");
    assertThat(request.allergens()).containsExactly("Milk");
    assertThatThrownBy(() -> request.allergens().add("Egg"))
        .isInstanceOf(UnsupportedOperationException.class);
    var view =
        new OfferModels.OfferView(
            "id",
            "Title",
            "Venue",
            "ready",
            "District",
            "Address",
            "/images/test.webp",
            1.0,
            750,
            1500,
            request.endsAt(),
            request.pickupStartsAt(),
            "Pickup",
            3,
            source);
    source.clear();
    assertThat(view.allergens()).containsExactly("Milk", "Nuts");
    assertThatThrownBy(() -> view.allergens().clear())
        .isInstanceOf(UnsupportedOperationException.class);
  }

  @Test
  void invalidNullCollectionsAndElementsStillReachBeanValidation() {
    try (var factory = Validation.buildDefaultValidatorFactory()) {
      var validator = factory.getValidator();
      assertThat(validator.validate(input(null)))
          .anyMatch(v -> v.getPropertyPath().toString().equals("allergens"));
      assertThat(validator.validate(input(Arrays.asList("Milk", null))))
          .anyMatch(v -> v.getPropertyPath().toString().startsWith("allergens"));
    }
  }

  @Test
  void entityRejectsInvalidPricesQuantityAndPickupWindow() {
    var original = input(List.of());
    Instant now = original.pickupStartsAt();
    for (int price : new int[] {-1, 0, 1501, 1_000_001}) {
      var invalid =
          new OfferModels.OfferInput(
              original.title(),
              original.venue(),
              original.category(),
              original.district(),
              original.address(),
              original.image(),
              original.distanceKm(),
              price,
              1500,
              original.endsAt(),
              now,
              "Pickup",
              3,
              List.of());
      assertThatThrownBy(() -> new Offer("bad", invalid, now))
          .isInstanceOf(IllegalArgumentException.class);
    }
  }

  @Test
  void entityRejectsNegativeInventoryAndInvalidPickupWindows() {
    var original = input(List.of());
    for (int quantity : new int[] {-1, 10001}) {
      var invalid =
          new OfferModels.OfferInput(
              original.title(),
              original.venue(),
              original.category(),
              original.district(),
              original.address(),
              original.image(),
              1.0,
              750,
              1500,
              original.endsAt(),
              original.pickupStartsAt(),
              "Pickup",
              quantity,
              List.of());
      assertThatThrownBy(() -> new Offer("bad", invalid, original.pickupStartsAt()))
          .isInstanceOf(IllegalArgumentException.class);
    }
    var invalidWindow =
        new OfferModels.OfferInput(
            original.title(),
            original.venue(),
            original.category(),
            original.district(),
            original.address(),
            original.image(),
            1.0,
            750,
            1500,
            original.endsAt(),
            original.endsAt(),
            "Pickup",
            3,
            List.of());
    assertThatThrownBy(() -> new Offer("bad", invalidWindow, original.pickupStartsAt()))
        .isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void optionalMinimumPriceDefaultsToPriceAndValidatesBounds() {
    var original = input(List.of());
    Instant now = original.pickupStartsAt();

    var defaulted = new Offer("default-floor", original, now);
    assertThat(defaulted.pricingContext().minimumPrice()).isEqualTo(750);

    var explicitInput =
        new OfferModels.OfferInput(
            original.title(),
            original.venue(),
            original.category(),
            original.district(),
            original.address(),
            original.image(),
            1.0,
            750,
            1500,
            original.endsAt(),
            now,
            "Pickup",
            3,
            List.of(),
            500);
    var explicit = new Offer("explicit-floor", explicitInput, now);
    assertThat(explicit.pricingContext().minimumPrice()).isEqualTo(500);

    try (var factory = Validation.buildDefaultValidatorFactory()) {
      var validator = factory.getValidator();
      var zeroMinimum =
          new OfferModels.OfferInput(
              original.title(),
              original.venue(),
              original.category(),
              original.district(),
              original.address(),
              original.image(),
              1.0,
              750,
              1500,
              original.endsAt(),
              now,
              "Pickup",
              3,
              List.of(),
              0);
      assertThat(validator.validate(zeroMinimum))
          .anyMatch(v -> v.getPropertyPath().toString().equals("minimumPrice"));
    }

    for (int invalidMin : new int[] {0, 751}) {
      var invalid =
          new OfferModels.OfferInput(
              original.title(),
              original.venue(),
              original.category(),
              original.district(),
              original.address(),
              original.image(),
              1.0,
              750,
              1500,
              original.endsAt(),
              now,
              "Pickup",
              3,
              List.of(),
              invalidMin);
      assertThatThrownBy(() -> new Offer("bad-floor", invalid, now))
          .isInstanceOf(IllegalArgumentException.class);
    }
  }
}

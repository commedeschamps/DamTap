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
  void dynamicPricingRequiresBothStrategyAndMarkdownRange() {
    var request = input(List.of());
    var item = new Offer("id", request, request.pickupStartsAt());
    assertThat(OfferModels.OfferView.from(item, 750, "dynamic-markdown-v1").dynamicPricing())
        .isFalse();
    item.updatePricing(750, 500);
    assertThat(OfferModels.OfferView.from(item, 750, "static").dynamicPricing()).isFalse();
    assertThat(OfferModels.OfferView.from(item, 750, "dynamic-markdown-v1").dynamicPricing())
        .isTrue();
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

  @Test
  void offerPricingUpdatesAndHistoryEntriesEnforceBounds() {
    var original = input(List.of());
    Instant now = original.pickupStartsAt();
    var offer = new Offer("priced", original, now);

    offer.updatePricing(650, 450);
    assertThat(offer.price()).isEqualTo(650);
    assertThat(offer.effectiveMinimumPrice()).isEqualTo(450);

    assertThatThrownBy(() -> offer.updatePricing(0, 1))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> offer.updatePricing(1501, 450))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> offer.updatePricing(650, 0))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> offer.updatePricing(650, 651))
        .isInstanceOf(IllegalArgumentException.class);

    var entry =
        OfferPriceHistory.record(
            "priced", 750, 650, 750, 450, "dynamic-markdown-v1", "Вечерняя уценка", now);
    assertThat(entry.id()).isNotNull();
    assertThat(entry.offerId()).isEqualTo("priced");
    assertThat(entry.previousPrice()).isEqualTo(750);
    assertThat(entry.newPrice()).isEqualTo(650);
    assertThat(entry.previousMinimumPrice()).isEqualTo(750);
    assertThat(entry.newMinimumPrice()).isEqualTo(450);
    assertThat(entry.strategy()).isEqualTo("dynamic-markdown-v1");
    assertThat(entry.reason()).isEqualTo("Вечерняя уценка");
    assertThat(entry.recordedAt()).isEqualTo(now);

    assertThatThrownBy(
            () -> OfferPriceHistory.record(" ", 750, 650, 750, 450, "static", "reason", now))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(
            () -> OfferPriceHistory.record("priced", 750, 650, 750, 450, " ", "reason", now))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(
            () -> OfferPriceHistory.record("priced", 750, 650, 750, 450, "static", " ", now))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(
            () -> OfferPriceHistory.record("priced", 750, 650, 750, 651, "static", "reason", now))
        .isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void offerRestoreRevertsReservedInventoryWithinInitialBounds() {
    var original = input(List.of());
    Instant now = original.pickupStartsAt();
    var offer = new Offer("restore-offer", original, now);

    offer.reserve(2, now);
    assertThat(offer.quantityLeft()).isEqualTo(1);

    offer.restore(2);
    assertThat(offer.quantityLeft()).isEqualTo(3);

    assertThatThrownBy(() -> offer.restore(0)).isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> offer.restore(1)).isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> offer.restore(10000)).isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void offerValidatesDeclaredSafeConsumptionDeadline() {
    var original = input(List.of());
    Instant now = original.pickupStartsAt();

    var withoutDeadline = new Offer("no-safety", original, now);
    assertThat(withoutDeadline.safeUntil()).isNull();

    var validInput =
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
            500,
            null,
            null,
            original.endsAt().plusSeconds(1800));
    var withDeadline = new Offer("with-safety", validInput, now);
    assertThat(withDeadline.safeUntil()).isEqualTo(original.endsAt().plusSeconds(1800));

    var unsafeInput =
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
            500,
            null,
            null,
            original.endsAt().minusSeconds(60));
    assertThatThrownBy(() -> new Offer("unsafe", unsafeInput, now))
        .isInstanceOf(IllegalArgumentException.class);
  }
}

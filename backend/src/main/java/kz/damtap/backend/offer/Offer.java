package kz.damtap.backend.offer;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import kz.damtap.backend.offer.OfferModels.OfferInput;

@Entity
@Table(name = "offers")
public class Offer {
  @Id
  @Column(length = 36)
  private String id;

  @Column(nullable = false, length = 160)
  private String title;

  @Column(nullable = false, length = 120)
  private String venue;

  @Column(nullable = false, length = 20)
  private String category;

  @Column(nullable = false, length = 100)
  private String district;

  @Column(nullable = false, length = 240)
  private String address;

  @Column(nullable = false)
  private String image;

  private double distanceKm;
  private Double latitude;
  private Double longitude;
  private int price;
  private int oldPrice;
  // Nullable for legacy rows. Do not fabricate historical values during schema upgrade.
  private Integer initialMarketplacePrice;
  private Integer minimumPrice;
  private Integer initialQuantity;

  @Column(nullable = false)
  private Instant endsAt;

  @Column(nullable = false)
  private Instant pickupStartsAt;

  @Column(nullable = false, length = 1000)
  private String pickupInstructions;

  private int quantityLeft;

  @Column(nullable = false)
  private Instant createdAt;

  @org.hibernate.annotations.BatchSize(size = 100)
  @ElementCollection
  @CollectionTable(name = "offer_allergens", joinColumns = @JoinColumn(name = "offer_id"))
  @OrderColumn(name = "allergen_order")
  @Column(name = "allergen", nullable = false, length = 80)
  private List<String> allergens = new ArrayList<>();

  protected Offer() {}

  public Offer(String id, OfferInput input, Instant now) {
    int effectiveMinimum = input.minimumPrice() == null ? input.price() : input.minimumPrice();
    if (input.price() < 1
        || input.oldPrice() < input.price()
        || effectiveMinimum < 1
        || effectiveMinimum > input.price()
        || input.price() > 1_000_000
        || input.oldPrice() > 1_000_000
        || input.quantityLeft() < 0
        || input.quantityLeft() > 10000
        || !input.pickupStartsAt().isBefore(input.endsAt()))
      throw new IllegalArgumentException("Invalid offer price, inventory or pickup window");
    this.id = id;
    title = input.title().strip();
    venue = input.venue().strip();
    category = input.category();
    district = input.district().strip();
    address = input.address().strip();
    image = input.image();
    distanceKm = input.distanceKm();
    latitude = input.latitude();
    longitude = input.longitude();
    price = input.price();
    oldPrice = input.oldPrice();
    initialMarketplacePrice = price;
    minimumPrice = effectiveMinimum;
    initialQuantity = input.quantityLeft();
    endsAt = input.endsAt();
    pickupStartsAt = input.pickupStartsAt();
    pickupInstructions = input.pickupInstructions().strip();
    quantityLeft = input.quantityLeft();
    allergens = new ArrayList<>(input.allergens());
    createdAt = now;
  }

  public String id() {
    return id;
  }

  public String title() {
    return title;
  }

  public String venue() {
    return venue;
  }

  public String category() {
    return category;
  }

  public String district() {
    return district;
  }

  public String address() {
    return address;
  }

  public String image() {
    return image;
  }

  public double distanceKm() {
    return distanceKm;
  }

  public Double latitude() {
    return latitude;
  }

  public Double longitude() {
    return longitude;
  }

  public int price() {
    return price;
  }

  public int oldPrice() {
    return oldPrice;
  }

  public Instant endsAt() {
    return endsAt;
  }

  public Instant pickupStartsAt() {
    return pickupStartsAt;
  }

  public String pickupInstructions() {
    return pickupInstructions;
  }

  public int quantityLeft() {
    return quantityLeft;
  }

  public int effectiveMinimumPrice() {
    return minimumPrice == null ? price : minimumPrice;
  }

  public void updatePricing(int newPrice, int newMinimumPrice) {
    if (newPrice < 1
        || newPrice > 1_000_000
        || newPrice > oldPrice
        || newMinimumPrice < 1
        || newMinimumPrice > newPrice) {
      throw new IllegalArgumentException("Invalid offer pricing bounds");
    }
    this.price = newPrice;
    this.minimumPrice = newMinimumPrice;
  }

  public Instant createdAt() {
    return createdAt;
  }

  public List<String> allergens() {
    return List.copyOf(allergens);
  }

  public void requireAvailable(int quantity, Instant now) {
    if (quantity < 1) throw new IllegalArgumentException("Quantity must be positive");
    if (!endsAt.isAfter(now))
      throw kz.damtap.backend.shared.BusinessErrors.error(
          org.springframework.http.HttpStatus.CONFLICT, "Срок предложения уже истёк.");
    if (quantity > quantityLeft)
      throw kz.damtap.backend.shared.BusinessErrors.error(
          org.springframework.http.HttpStatus.CONFLICT, "Недостаточно порций. Обновите страницу.");
  }

  public void reserve(int quantity, Instant now) {
    requireAvailable(quantity, now);
    quantityLeft -= quantity;
  }

  public void restore(int quantity) {
    if (quantity < 1 || quantityLeft + quantity > 10000)
      throw new IllegalArgumentException("Invalid restored quantity");
    if (initialQuantity != null && quantityLeft + quantity > initialQuantity)
      throw new IllegalArgumentException("Restored quantity exceeds initial inventory");
    quantityLeft += quantity;
  }

  public kz.damtap.backend.pricing.PricingContext pricingContext() {
    return new kz.damtap.backend.pricing.PricingContext(
        oldPrice,
        initialMarketplacePrice == null
            ? java.util.OptionalInt.empty()
            : java.util.OptionalInt.of(initialMarketplacePrice),
        price,
        minimumPrice == null ? price : minimumPrice,
        pickupStartsAt,
        endsAt,
        initialQuantity == null
            ? java.util.OptionalInt.empty()
            : java.util.OptionalInt.of(initialQuantity),
        quantityLeft);
  }
}

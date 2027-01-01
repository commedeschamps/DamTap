package kz.damtap.backend.offer;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import kz.damtap.backend.offer.OfferModels.OfferInput;
import kz.damtap.backend.pricing.PricingMode;
import kz.damtap.backend.pricing.PricingPriority;
import kz.damtap.backend.shared.BusinessErrors;
import org.springframework.http.HttpStatus;
import org.springframework.lang.Nullable;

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
  @Nullable private UUID restaurantId;
  @Nullable private UUID locationId;

  @Enumerated(EnumType.STRING)
  @Column(length = 12)
  @Nullable
  private PublicationState publicationState;

  @Enumerated(EnumType.STRING)
  @Column(length = 10)
  @Nullable
  private PricingMode pricingMode;

  @Enumerated(EnumType.STRING)
  @Column(length = 20)
  @Nullable
  private PricingPriority pricingPriority;

  enum PublicationState {
    DRAFT,
    PUBLISHED,
    WITHDRAWN
  }

  @Nullable private Double latitude;
  @Nullable private Double longitude;
  private int price;
  private int oldPrice;
  // Nullable for legacy rows. Do not fabricate historical values during schema upgrade.
  @Nullable private Integer initialMarketplacePrice;
  @Nullable private Integer minimumPrice;
  @Nullable private Integer initialQuantity;
  @Nullable private Instant publishedAt;
  @Nullable private Integer allocatedPortions;

  @Enumerated(EnumType.STRING)
  @Column(length = 10)
  @Nullable
  private PricingMode publishedPricingMode;

  @Column(nullable = false)
  private Instant endsAt;

  @Nullable private Instant safeUntil;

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
    this.id = id;
    createdAt = now;
    apply(input);
  }

  private void apply(OfferInput input) {
    int effectiveMinimum = input.validatedMinimumPrice();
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
    safeUntil = input.safeUntil();
    pickupStartsAt = input.pickupStartsAt();
    pickupInstructions = input.pickupInstructions().strip();
    quantityLeft = input.quantityLeft();
    allergens.clear();
    allergens.addAll(input.allergens());
  }

  static Offer draft(
      String id,
      UUID restaurant,
      UUID location,
      OfferInput input,
      PricingMode mode,
      @Nullable PricingPriority priority,
      Instant now) {
    var offer = new Offer(id, input, now);
    offer.restaurantId = restaurant;
    offer.publicationState = PublicationState.DRAFT;
    offer.locationId = location;
    offer.pricingMode = mode;
    offer.pricingPriority = priority;
    return offer;
  }

  void editDraft(
      UUID location, OfferInput input, PricingMode mode, @Nullable PricingPriority priority) {
    requireState(PublicationState.DRAFT);
    apply(input);
    locationId = location;
    pricingMode = mode;
    pricingPriority = priority;
  }

  @Nullable
  public UUID locationId() {
    return locationId;
  }

  @Nullable
  public UUID restaurantId() {
    return restaurantId;
  }

  boolean publiclyVisible() {
    return publicationState == null || publicationState == PublicationState.PUBLISHED;
  }

  String lifecycle(Instant now) {
    if (publicationState == PublicationState.DRAFT) return PublicationState.DRAFT.name();
    if (publicationState == PublicationState.WITHDRAWN) return PublicationState.WITHDRAWN.name();
    if (!endsAt.isAfter(now)) return "EXPIRED";
    return quantityLeft == 0 ? "SOLD_OUT" : "PUBLISHED";
  }

  void publish(Instant now) {
    requireState(PublicationState.DRAFT);
    if (!endsAt.isAfter(now) || quantityLeft == 0)
      throw BusinessErrors.error(HttpStatus.CONFLICT, "Нужны остаток и будущий срок выдачи.");
    publicationState = PublicationState.PUBLISHED;
    publishedAt = now;
    allocatedPortions = quantityLeft;
    publishedPricingMode = pricingMode;
  }

  PartnerOfferModels.PublicationSnapshot publicationSnapshot() {
    return new PartnerOfferModels.PublicationSnapshot(
        publishedAt, allocatedPortions, publishedPricingMode);
  }

  void refreshLocation(
      String name, String area, String pickupAddress, @Nullable Double lat, @Nullable Double lng) {
    venue = name;
    district = area;
    address = pickupAddress;
    latitude = lat;
    longitude = lng;
  }

  void changeMode(PricingMode mode) {
    pricingMode = mode;
  }

  void changePriority(PricingPriority priority) {
    pricingPriority = priority;
  }

  void withdraw(Instant now) {
    requireActivePublication(now);
    publicationState = PublicationState.WITHDRAWN;
  }

  void adjustStock(int adjustment, Instant now) {
    requireActivePublication(now);
    int available = quantityLeft + adjustment;
    var initial = initialQuantity;
    if (initial == null)
      throw BusinessErrors.error(HttpStatus.CONFLICT, "Исходный остаток предложения неизвестен.");
    int capacity = initial + adjustment;
    if (available < 0 || capacity > 10000)
      throw BusinessErrors.error(HttpStatus.CONFLICT, "Остаток выходит за допустимые границы.");
    quantityLeft = available;
    initialQuantity = capacity;
  }

  void requireActivePublication(Instant now) {
    requireState(PublicationState.PUBLISHED);
    if (!endsAt.isAfter(now))
      throw BusinessErrors.error(HttpStatus.CONFLICT, "Срок предложения уже истёк.");
  }

  private void requireState(PublicationState expected) {
    if (publicationState != expected)
      throw BusinessErrors.error(HttpStatus.CONFLICT, "Действие недоступно в текущем статусе.");
  }

  int maximumFloor() {
    var initial = initialMarketplacePrice;
    return initial == null ? oldPrice : initial;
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

  void replacePhoto(String photo) {
    image = photo;
  }

  public String image() {
    return image;
  }

  public double distanceKm() {
    return distanceKm;
  }

  @Nullable
  public Double latitude() {
    return latitude;
  }

  @Nullable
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

  @Nullable
  public Instant safeUntil() {
    return safeUntil;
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
    var floor = minimumPrice;
    return floor == null ? price : floor;
  }

  public void updatePricing(int newPrice, int newMinimumPrice) {
    OfferModels.requirePriceRange(newPrice, newMinimumPrice, oldPrice);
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
    if (!publiclyVisible())
      throw BusinessErrors.error(HttpStatus.NOT_FOUND, "Предложение не найдено.");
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
    var initial = initialQuantity;
    if (initial != null && quantityLeft + quantity > initial)
      throw new IllegalArgumentException("Restored quantity exceeds initial inventory");
    quantityLeft += quantity;
  }

  public kz.damtap.backend.pricing.PricingContext pricingContext() {
    var initialPrice = initialMarketplacePrice;
    var initialStock = initialQuantity;
    return new kz.damtap.backend.pricing.PricingContext(
        oldPrice,
        initialPrice == null
            ? java.util.OptionalInt.empty()
            : java.util.OptionalInt.of(initialPrice),
        price,
        effectiveMinimumPrice(),
        pickupStartsAt,
        endsAt,
        initialStock == null
            ? java.util.OptionalInt.empty()
            : java.util.OptionalInt.of(initialStock),
        quantityLeft,
        pricingMode,
        pricingPriority);
  }
}

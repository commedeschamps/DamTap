package kz.damtap.backend.offer;

import static kz.damtap.backend.shared.BusinessErrors.*;

import java.time.Clock;
import java.util.*;
import kz.damtap.backend.offer.OfferModels.*;
import kz.damtap.backend.pricing.PricingService;
import kz.damtap.backend.restaurant.RestaurantAvailability;
import kz.damtap.backend.shared.PageResponse;
import kz.damtap.backend.shared.audit.AuditLog;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class OfferService {
  private static final Set<String> CATEGORIES =
      Set.of(
          "all", "ready", "bakery", "fruits", "dairy", "meat", "groceries", "drinks", "desserts");
  private final OfferRepository offers;
  private final OfferPriceHistoryRepository priceHistory;
  private final PricingService pricing;
  private final Clock clock;
  private final OfferCatalogue catalogue;

  private final RestaurantAvailability restaurants;
  private final AuditLog audit;

  public OfferService(
      RestaurantAvailability restaurants,
      OfferRepository offers,
      OfferPriceHistoryRepository priceHistory,
      PricingService pricing,
      Clock clock,
      OfferCatalogue catalogue,
      AuditLog audit) {
    this.offers = offers;
    this.restaurants = restaurants;
    this.priceHistory = priceHistory;
    this.pricing = pricing;
    this.clock = clock;
    this.catalogue = catalogue;
    this.audit = audit;
  }

  public List<OfferView> offers(String query, String category, String sort) {
    validateFilters(category, sort);
    var selection = catalogue.priced(query, CatalogueFilters.defaults(), pricing);
    return selection.search(query, category, sort, null).stream()
        .map(
            offer ->
                OfferView.from(
                    offer, selection.price(offer), pricing.strategyName(offer.pricingContext())))
        .toList();
  }

  // Two spare rows per collection allow local expiry between refreshes.
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public CataloguePage home() {
    var filters = CatalogueFilters.defaults();
    var selection = catalogue.priced("", filters, pricing);
    var grid = PageRequest.of(0, 8);
    var featured = PageRequest.of(0, 7);
    var unique = new LinkedHashMap<String, OfferView>();
    var recommended = selection.search("", "all", "recommended", grid);
    var deals = selection.search("", "all", "featured", featured);
    for (var collection : List.of(recommended, deals)) {
      for (Offer item : collection) {
        unique.computeIfAbsent(
            item.id(),
            id ->
                OfferView.from(
                    item, selection.price(item), pricing.strategyName(item.pricingContext())));
      }
    }
    var counts = categoryCounts(selection, "", filters);
    return new CataloguePage(
        List.copyOf(unique.values()),
        0,
        grid.getPageSize() + featured.getPageSize(),
        counts.get("all"),
        counts,
        List.of(),
        null,
        0);
  }

  private static Map<String, Long> categoryCounts(
      OfferCatalogue selection, String query, CatalogueFilters extra) {
    var counts = new HashMap<String, Long>();
    for (String key : CATEGORIES) counts.put(key, selection.count(query, key, extra));
    return counts;
  }

  public CataloguePage page(
      String query, String category, String sort, int page, int size, CatalogueFilters extra) {
    validateFilters(category, sort);
    var request = PageRequest.of(page, size);
    var selection = catalogue.priced(query, extra, pricing);
    var items =
        selection.search(query, category, sort, request, extra).stream()
            .map(
                offer ->
                    OfferView.from(
                        offer,
                        selection.price(offer),
                        pricing.strategyName(offer.pricingContext()),
                        extra.origin()))
            .toList();
    var counts = categoryCounts(selection, query, extra);
    return new CataloguePage(
        items,
        page,
        size,
        selection.count(query, category, extra),
        counts,
        selection.districts(),
        selection.priceBounds(query, category, extra),
        selection.withoutCoordinates(query, category, extra));
  }

  private static void validateFilters(String category, String sort) {
    if (!CATEGORIES.contains(category))
      throw error(HttpStatus.BAD_REQUEST, "Неизвестная категория.");
    if (!Set.of("recommended", "distance", "price", "ending", "discount").contains(sort))
      throw error(HttpStatus.BAD_REQUEST, "Неизвестная сортировка.");
  }

  public PageResponse<OfferView> restaurantOffers(UUID restaurant, int page, int size) {
    if (!restaurants.isActive(restaurant))
      throw error(HttpStatus.NOT_FOUND, "Заведение не найдено.");
    var listing = offers.currentRestaurant(restaurant, clock.instant(), PageRequest.of(page, size));
    return new PageResponse<>(
        listing.map(this::toView).getContent(), page, size, listing.getTotalElements());
  }

  public List<String> restaurantPhotos(UUID restaurant) {
    if (!restaurants.isActive(restaurant))
      throw error(HttpStatus.NOT_FOUND, "Заведение не найдено.");
    return offers.restaurantPhotos(restaurant, PageRequest.of(0, 3));
  }

  public List<OfferView> currentSelection(List<String> ids) {
    var now = clock.instant();
    var available = new HashMap<String, Offer>();
    for (var offer : offers.findAllById(ids)) {
      if (offer.publiclyVisible()
          && offer.quantityLeft() > 0
          && offer.endsAt().isAfter(now)
          && restaurants.isActive(offer.restaurantId())) available.put(offer.id(), offer);
    }
    return ids.stream().map(available::get).filter(Objects::nonNull).map(this::toView).toList();
  }

  public OfferView offer(String id) {
    return toView(
        offers
            .findById(id)
            .filter(Offer::publiclyVisible)
            .filter(offer -> restaurants.isActive(offer.restaurantId()))
            .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Предложение не найдено.")));
  }

  @Transactional
  public OfferView createOffer(OfferInput input) {
    if (input.oldPrice() < input.price()) {
      throw error(HttpStatus.BAD_REQUEST, "Старая цена не может быть ниже новой.");
    }
    var minimumPrice = input.minimumPrice();
    if (minimumPrice != null && minimumPrice > input.price()) {
      throw error(HttpStatus.BAD_REQUEST, "Минимальная цена не может быть выше цены предложения.");
    }
    if (!input.endsAt().isAfter(clock.instant())
        || !input.pickupStartsAt().isBefore(input.endsAt())) {
      throw error(HttpStatus.BAD_REQUEST, "Проверьте начало и окончание выдачи.");
    }
    var safeUntil = input.safeUntil();
    if (safeUntil != null && safeUntil.isBefore(input.endsAt())) {
      throw error(
          HttpStatus.BAD_REQUEST,
          "Срок безопасного употребления не может быть раньше окончания выдачи.");
    }
    var offer = offers.save(new Offer(UUID.randomUUID().toString(), input, clock.instant()));
    audit.record(
        AuditLog.LEGACY_ACTOR, "CREATE_OFFER", "OFFER", offer.id(), null, "Создано предложение");
    return toView(offer);
  }

  @Transactional
  public OfferView updatePricing(String id, OfferPriceUpdate input) {
    Offer offer =
        offers
            .findForReservation(id)
            .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Предложение не найдено."));
    int oldPrice = offer.price();
    int oldFloor = offer.effectiveMinimumPrice();
    var response = updatePricing(offer, input);
    String change =
        oldPrice
            + " → "
            + offer.price()
            + " KZT / "
            + oldFloor
            + " → "
            + offer.effectiveMinimumPrice()
            + " KZT";
    audit.record(AuditLog.LEGACY_ACTOR, "SET_PRICE", "OFFER", id, input.reason().strip(), change);
    return response;
  }

  OfferView updatePricing(Offer offer, OfferPriceUpdate input) {
    int previousPrice = offer.price();
    int previousMin = offer.effectiveMinimumPrice();
    int newPrice = input.price();
    var requestedMinimum = input.minimumPrice();
    int newMin = requestedMinimum == null ? previousMin : requestedMinimum;
    if (newPrice > offer.oldPrice()) {
      throw error(HttpStatus.BAD_REQUEST, "Цена предложения не может быть выше старой цены.");
    }
    if (newMin > newPrice || newMin > offer.maximumFloor()) {
      throw error(HttpStatus.BAD_REQUEST, "Минимальная цена не может быть выше цены предложения.");
    }
    offer.updatePricing(newPrice, newMin);
    priceHistory.save(
        OfferPriceHistory.record(
            offer.id(),
            previousPrice,
            newPrice,
            previousMin,
            newMin,
            pricing.strategyName(offer.pricingContext()),
            input.reason().strip(),
            clock.instant()));
    return toView(offer);
  }

  public List<OfferPriceHistoryView> priceHistory(String id) {
    if (!offers.existsById(id)) {
      throw error(HttpStatus.NOT_FOUND, "Предложение не найдено.");
    }
    return priceHistory.findByOfferIdOrderByRecordedAtDescIdDesc(id).stream()
        .map(OfferPriceHistoryView::from)
        .toList();
  }

  OfferView toView(Offer offer) {
    return OfferView.from(
        offer,
        pricing.effectivePrice(offer.pricingContext()),
        pricing.strategyName(offer.pricingContext()));
  }

  // Requires the caller's write transaction; lock lives until its commit/rollback.
  @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
  public boolean lockRestaurantForReservation(String offerId) {
    return restaurants.lockForNewReservation(offers.restaurantForOffer(offerId).orElse(null));
  }

  public Offer lockForReservation(String id) {
    return offers
        .findForReservation(id)
        .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Предложение не найдено."));
  }
}

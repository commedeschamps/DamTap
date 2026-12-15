package kz.damtap.backend.offer;

import static kz.damtap.backend.shared.BusinessErrors.*;

import java.time.Clock;
import java.util.*;
import kz.damtap.backend.offer.OfferModels.*;
import kz.damtap.backend.pricing.PricingService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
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

  public OfferService(
      OfferRepository offers,
      OfferPriceHistoryRepository priceHistory,
      PricingService pricing,
      Clock clock,
      OfferCatalogue catalogue) {
    this.offers = offers;
    this.priceHistory = priceHistory;
    this.pricing = pricing;
    this.clock = clock;
    this.catalogue = catalogue;
  }

  public List<OfferView> offers(String query, String category, String sort) {
    validateFilters(category, sort);
    var selection = catalogue.priced(query, CatalogueFilters.defaults(), pricing);
    return selection.search(query, category, sort, null).stream()
        .map(offer -> OfferView.from(offer, selection.price(offer)))
        .toList();
  }

  public CataloguePage page(
      String query, String category, String sort, int page, int size, CatalogueFilters extra) {
    validateFilters(category, sort);
    var request = org.springframework.data.domain.PageRequest.of(page, size);
    var selection = catalogue.priced(query, extra, pricing);
    var items =
        selection.search(query, category, sort, request, extra).stream()
            .map(offer -> OfferView.from(offer, selection.price(offer), extra.origin()))
            .toList();
    var counts = new java.util.HashMap<String, Long>();
    for (String key : CATEGORIES) counts.put(key, selection.count(query, key, extra));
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

  public OfferView offer(String id) {
    return toView(
        offers
            .findById(id)
            .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Предложение не найдено.")));
  }

  @Transactional
  public OfferView createOffer(OfferInput input) {
    if (input.oldPrice() < input.price()) {
      throw error(HttpStatus.BAD_REQUEST, "Старая цена не может быть ниже новой.");
    }
    if (input.minimumPrice() != null && input.minimumPrice() > input.price()) {
      throw error(HttpStatus.BAD_REQUEST, "Минимальная цена не может быть выше цены предложения.");
    }
    if (!input.endsAt().isAfter(clock.instant())
        || !input.pickupStartsAt().isBefore(input.endsAt())) {
      throw error(HttpStatus.BAD_REQUEST, "Проверьте начало и окончание выдачи.");
    }
    return toView(offers.save(new Offer(UUID.randomUUID().toString(), input, clock.instant())));
  }

  @Transactional
  public OfferView updatePricing(String id, OfferPriceUpdate input) {
    Offer offer =
        offers
            .findForReservation(id)
            .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Предложение не найдено."));
    int previousPrice = offer.price();
    int previousMin = offer.effectiveMinimumPrice();
    int newPrice = input.price();
    int newMin = input.minimumPrice() == null ? previousMin : input.minimumPrice();
    if (newPrice > offer.oldPrice()) {
      throw error(HttpStatus.BAD_REQUEST, "Цена предложения не может быть выше старой цены.");
    }
    if (newMin > newPrice) {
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
            pricing.strategyName(),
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

  private OfferView toView(Offer offer) {
    return OfferView.from(offer, pricing.effectivePrice(offer.pricingContext()));
  }

  // Requires the caller's write transaction; lock lives until its commit/rollback.
  @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
  public Offer lockForReservation(String id) {
    return offers
        .findForReservation(id)
        .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Предложение не найдено."));
  }
}

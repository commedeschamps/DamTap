package kz.damtap.backend.offer;

import static kz.damtap.backend.shared.BusinessErrors.*;

import java.time.Clock;
import java.util.*;
import kz.damtap.backend.offer.OfferModels.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class OfferService {
  private static final Set<String> CATEGORIES =
      Set.of("all", "ready", "bakery", "fruits", "dairy", "meat", "groceries", "drinks");
  private final OfferRepository offers;
  private final Clock clock;
  private final OfferCatalogue catalogue;

  public OfferService(OfferRepository offers, Clock clock, OfferCatalogue catalogue) {
    this.offers = offers;
    this.clock = clock;
    this.catalogue = catalogue;
  }

  public List<OfferView> offers(String query, String category, String sort) {
    validateFilters(category, sort);
    return catalogue.search(query, category, sort, null).stream().map(OfferView::from).toList();
  }

  public kz.damtap.backend.shared.PageResponse<OfferView> page(
      String query, String category, String sort, int page, int size) {
    validateFilters(category, sort);
    var request = org.springframework.data.domain.PageRequest.of(page, size);
    var items =
        catalogue.search(query, category, sort, request).stream().map(OfferView::from).toList();
    return new kz.damtap.backend.shared.PageResponse<>(
        items, page, size, catalogue.count(query, category));
  }

  private static void validateFilters(String category, String sort) {
    if (!CATEGORIES.contains(category))
      throw error(HttpStatus.BAD_REQUEST, "Неизвестная категория.");
    if (!Set.of("recommended", "distance", "price", "ending", "discount").contains(sort))
      throw error(HttpStatus.BAD_REQUEST, "Неизвестная сортировка.");
  }

  public OfferView offer(String id) {
    return OfferView.from(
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
    return OfferView.from(
        offers.save(new Offer(UUID.randomUUID().toString(), input, clock.instant())));
  }

  // Requires the caller's write transaction; lock lives until its commit/rollback.
  @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
  public Offer lockForReservation(String id) {
    return offers
        .findForReservation(id)
        .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Предложение не найдено."));
  }
}

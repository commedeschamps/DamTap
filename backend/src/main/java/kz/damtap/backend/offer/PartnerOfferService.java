package kz.damtap.backend.offer;

import static kz.damtap.backend.shared.BusinessErrors.error;

import java.time.Clock;
import java.time.ZoneId;
import java.util.UUID;
import kz.damtap.backend.offer.OfferModels.OfferInput;
import kz.damtap.backend.offer.OfferModels.OfferPriceHistoryView;
import kz.damtap.backend.offer.OfferModels.OfferPriceUpdate;
import kz.damtap.backend.offer.PartnerOfferModels.*;
import kz.damtap.backend.pricing.PricingMode;
import kz.damtap.backend.pricing.PricingService;
import kz.damtap.backend.restaurant.RestaurantModels.LocationView;
import kz.damtap.backend.restaurant.RestaurantService;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
class PartnerOfferService {
  private static final ZoneId ZONE = ZoneId.of("Asia/Almaty");
  private final RestaurantService restaurants;
  private final OfferRepository repository;
  private final OfferService offers;
  private final PricingService pricing;
  private final Clock clock;
  private final OfferPriceHistoryRepository history;

  PartnerOfferService(
      RestaurantService restaurants,
      OfferRepository repository,
      OfferService offers,
      PricingService pricing,
      Clock clock,
      OfferPriceHistoryRepository history) {
    this.restaurants = restaurants;
    this.repository = repository;
    this.offers = offers;
    this.pricing = pricing;
    this.clock = clock;
    this.history = history;
  }

  PageResponse<ManagedOffer> list(UUID restaurant, String subject, int page, int size) {
    restaurants.requireMember(restaurant, subject);
    var result =
        repository.findByRestaurantIdOrderByCreatedAtDescIdDesc(
            restaurant, PageRequest.of(page, size));
    return new PageResponse<>(
        result.map(this::view).getContent(), page, size, result.getTotalElements());
  }

  @Transactional
  ManagedOffer create(UUID restaurant, String subject, DraftInput input) {
    restaurants.lockMember(restaurant, subject);
    var data = draftData(restaurant, input);
    return view(
        repository.save(
            Offer.draft(
                UUID.randomUUID().toString(),
                restaurant,
                input.locationId(),
                data,
                input.pricingMode(),
                clock.instant())));
  }

  @Transactional
  ManagedOffer edit(UUID restaurant, String subject, String id, DraftInput input) {
    var offer = lockOwned(restaurant, subject, id);
    int previous = offer.price();
    int floor = offer.effectiveMinimumPrice();
    offer.editDraft(input.locationId(), draftData(restaurant, input), input.pricingMode());
    if (previous != offer.price() || floor != offer.effectiveMinimumPrice()) {
      history.save(
          OfferPriceHistory.record(
              id,
              previous,
              offer.price(),
              floor,
              offer.effectiveMinimumPrice(),
              pricing.strategyName(offer.pricingContext()),
              "Редактирование черновика",
              clock.instant()));
    }
    return view(offer);
  }

  @Transactional
  ManagedOffer publish(UUID restaurant, String subject, String id) {
    var offer = lockOwned(restaurant, subject, id);
    var location = restaurants.location(restaurant, offer.locationId());
    requireWindow(location, offer.pickupStartsAt(), offer.endsAt());
    offer.publish(clock.instant());
    offer.refreshLocation(
        location.name(),
        location.district(),
        location.address(),
        location.latitude(),
        location.longitude());
    return view(offer);
  }

  @Transactional
  ManagedOffer withdraw(UUID restaurant, String subject, String id) {
    var offer = lockOwned(restaurant, subject, id);
    offer.withdraw(clock.instant());
    return view(offer);
  }

  @Transactional
  ManagedOffer stock(UUID restaurant, String subject, String id, StockInput input) {
    var offer = lockOwned(restaurant, subject, id);
    offer.adjustStock(input.adjustment(), clock.instant());
    return view(offer);
  }

  @Transactional
  ManagedOffer price(UUID restaurant, String subject, String id, ManagedPriceInput input) {
    var offer = lockOwned(restaurant, subject, id);
    offer.requireActivePublication(clock.instant());
    if (input.pricingMode() != null) {
      requireMode(input.pricingMode());
      offer.changeMode(input.pricingMode());
    }
    return new ManagedOffer(
        offers.updatePricing(
            offer, new OfferPriceUpdate(input.price(), input.minimumPrice(), input.reason())),
        offer.locationId(),
        offer.lifecycle(clock.instant()));
  }

  PageResponse<OfferPriceHistoryView> history(
      UUID restaurant, String subject, String id, int page, int size) {
    restaurants.requireMember(restaurant, subject);
    repository
        .findById(id)
        .filter(o -> restaurant.equals(o.restaurantId()))
        .orElseThrow(PartnerOfferService::missing);
    var entries = history.findByOfferIdOrderByRecordedAtDescIdDesc(id, PageRequest.of(page, size));
    return new PageResponse<>(
        entries.map(OfferPriceHistoryView::from).getContent(),
        page,
        size,
        entries.getTotalElements());
  }

  private Offer lockOwned(UUID restaurant, String subject, String id) {
    restaurants.lockMember(restaurant, subject);
    // Scope the lookup before taking a write lock on the offer.
    return repository.lockOwned(restaurant, id).orElseThrow(PartnerOfferService::missing);
  }

  private ManagedOffer view(Offer offer) {
    return new ManagedOffer(
        offers.toView(offer), offer.locationId(), offer.lifecycle(clock.instant()));
  }

  private OfferInput draftData(UUID restaurant, DraftInput input) {
    var location = restaurants.location(restaurant, input.locationId());
    requireWindow(location, input.pickupStartsAt(), input.endsAt());
    if (input.oldPrice() < input.price()
        || input.minimumPrice() != null && input.minimumPrice() > input.price())
      throw error(HttpStatus.BAD_REQUEST, "Проверьте диапазон цены.");
    requireMode(input.pricingMode());
    return OfferModels.fromDraft(input, location);
  }

  private void requireMode(PricingMode mode) {
    if (mode == PricingMode.DYNAMIC && "static".equals(pricing.strategyName()))
      throw error(HttpStatus.CONFLICT, "Динамическая стратегия отключена настройками сервера.");
  }

  static void requireWindow(LocationView location, java.time.Instant start, java.time.Instant end) {
    var from = start.atZone(ZONE);
    var to = end.atZone(ZONE);
    if (!start.isBefore(end)
        || !from.toLocalDate().equals(to.toLocalDate())
        || location.hours().stream()
            .noneMatch(
                hours ->
                    hours.dayOfWeek() == from.getDayOfWeek().getValue()
                        && !from.toLocalTime().isBefore(hours.opensAt())
                        && !to.toLocalTime().isAfter(hours.closesAt()))) {
      throw error(HttpStatus.BAD_REQUEST, "Окно выдачи должно входить в часы работы точки.");
    }
  }

  private static RuntimeException missing() {
    return error(HttpStatus.NOT_FOUND, "Предложение не найдено.");
  }
}

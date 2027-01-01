package kz.damtap.backend.offer;

import static kz.damtap.backend.shared.BusinessErrors.error;

import java.time.Clock;
import java.time.ZoneId;
import java.util.UUID;
import kz.damtap.backend.offer.OfferModels.OfferInput;
import kz.damtap.backend.offer.OfferModels.OfferPriceHistoryView;
import kz.damtap.backend.offer.OfferModels.OfferPriceUpdate;
import kz.damtap.backend.offer.PartnerOfferModels.*;
import kz.damtap.backend.operations.RestaurantOperations;
import kz.damtap.backend.pricing.PricingMode;
import kz.damtap.backend.pricing.PricingService;
import kz.damtap.backend.restaurant.RestaurantModels.LocationView;
import kz.damtap.backend.restaurant.RestaurantService;
import kz.damtap.backend.shared.CustomerActivity;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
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
  private final OfferPhotos photos;
  private final RestaurantOperations operations;
  private final OfferPriceHistoryRepository history;
  private final CustomerActivity activity;

  PartnerOfferService(
      RestaurantService restaurants,
      OfferRepository repository,
      OfferService offers,
      PricingService pricing,
      Clock clock,
      OfferPhotos photos,
      RestaurantOperations operations,
      OfferPriceHistoryRepository history,
      CustomerActivity activity) {
    this.restaurants = restaurants;
    this.repository = repository;
    this.offers = offers;
    this.pricing = pricing;
    this.clock = clock;
    this.photos = photos;
    this.operations = operations;
    this.history = history;
    this.activity = activity;
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  PageResponse<ManagedOffer> list(
      UUID restaurant, String subject, @Nullable UUID locationId, int page, int size) {
    restaurants.requireMember(restaurant, subject);
    if (locationId != null) restaurants.location(restaurant, locationId);
    var result = repository.pageRestaurant(restaurant, locationId, PageRequest.of(page, size));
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
                input.pricingPriority(),
                clock.instant())));
  }

  @Transactional
  ManagedOffer edit(UUID restaurant, String subject, String id, DraftInput input) {
    var offer = lockOwned(restaurant, subject, id);
    int previous = offer.price();
    int floor = offer.effectiveMinimumPrice();
    offer.editDraft(
        input.locationId(),
        draftData(restaurant, input),
        input.pricingMode(),
        input.pricingPriority());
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
  ManagedOffer replacePhoto(UUID restaurant, String subject, String id, PhotoInput input) {
    var offer = lockOwned(restaurant, subject, id);
    photos.requireAttachable(restaurant, input.image());
    offer.replacePhoto(input.image());
    return view(offer);
  }

  @Transactional
  ManagedOffer publish(UUID restaurant, String subject, String id) {
    var offer = lockOwned(restaurant, subject, id);
    var location = restaurants.location(restaurant, offer.locationId());
    requireWindow(location, offer.pickupStartsAt(), offer.endsAt());
    operations.requireOpen(restaurant, offer.pickupStartsAt());
    var publishedAt = clock.instant();
    offer.publish(publishedAt);
    offer.refreshLocation(
        location.name(),
        location.district(),
        location.address(),
        location.latitude(),
        location.longitude());
    activity.publication(restaurant, id, publishedAt);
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
    operations.requireOpen(restaurant, offer.pickupStartsAt());
    var now = clock.instant();
    offer.adjustStock(input.adjustment(), now);
    operations.recordStockMovement(id, input.adjustment(), subject, input.reason(), now);
    return view(offer);
  }

  @Transactional
  ManagedOffer price(UUID restaurant, String subject, String id, ManagedPriceInput input) {
    var offer = lockOwned(restaurant, subject, id);
    offer.requireActivePublication(clock.instant());
    var mode = input.pricingMode();
    if (mode != null) {
      requireMode(mode);
      offer.changeMode(mode);
    }
    var priority = input.pricingPriority();
    if (priority != null) {
      offer.changePriority(priority);
    }
    var updated =
        offers.updatePricing(
            offer, new OfferPriceUpdate(input.price(), input.minimumPrice(), input.reason()));
    return view(offer, updated);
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
    return view(offer, offers.toView(offer));
  }

  private ManagedOffer view(Offer offer, OfferModels.OfferView view) {
    return new ManagedOffer(
        view,
        offer.locationId(),
        offer.lifecycle(clock.instant()),
        offer.price(),
        offer.effectiveMinimumPrice(),
        offer.pricingContext().mode(),
        offer.pricingContext().effectivePriority(),
        offer.publicationSnapshot());
  }

  private OfferInput draftData(UUID restaurant, DraftInput input) {
    var location = restaurants.location(restaurant, input.locationId());
    requireWindow(location, input.pickupStartsAt(), input.endsAt());
    var safeUntil = input.safeUntil();
    if (safeUntil != null && safeUntil.isBefore(input.endsAt())) {
      throw error(
          HttpStatus.BAD_REQUEST,
          "Срок безопасного употребления не может быть раньше окончания выдачи.");
    }
    var floor = input.minimumPrice();
    if (input.oldPrice() < input.price() || floor != null && floor > input.price())
      throw error(HttpStatus.BAD_REQUEST, "Проверьте диапазон цены.");
    requireMode(input.pricingMode());
    photos.requireAttachable(restaurant, input.image());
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

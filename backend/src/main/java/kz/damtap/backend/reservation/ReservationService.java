package kz.damtap.backend.reservation;

import static kz.damtap.backend.shared.BusinessErrors.*;

import java.time.Clock;
import java.time.Instant;
import java.util.*;
import kz.damtap.backend.offer.Offer;
import kz.damtap.backend.offer.OfferService;
import kz.damtap.backend.reservation.ReservationModels.*;
import kz.damtap.backend.shared.CustomerActivity;
import kz.damtap.backend.shared.CustomerActivity.Type;
import kz.damtap.backend.shared.PageResponse;
import kz.damtap.backend.shared.audit.AuditLog;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ReservationService {
  private final OfferService offers;
  private final ReservationRepository reservations;
  private final Clock clock;
  private final ReservationMetrics metrics;
  private final AuditLog audit;
  private final CustomerActivity activity;
  private final kz.damtap.backend.pricing.PricingService pricing;

  public ReservationService(
      OfferService offers,
      ReservationRepository reservations,
      Clock clock,
      kz.damtap.backend.pricing.PricingService pricing,
      ReservationMetrics metrics,
      AuditLog audit,
      CustomerActivity activity) {
    this.offers = offers;
    this.reservations = reservations;
    this.clock = clock;
    this.pricing = pricing;
    this.metrics = metrics;
    this.audit = audit;
    this.activity = activity;
  }

  @Transactional
  public ReservationView reserve(ReservationInput input, String customerId) {
    return reserveLocked(input, customerId, null);
  }

  @Transactional
  ReservationView reserveKeyed(ReservationInput input, String customerId, String key) {
    var previous = replay(input, customerId, key);
    if (previous.isPresent()) return previous.get();
    return reserveLocked(input, customerId, key);
  }

  private ReservationView reserveLocked(
      ReservationInput input, String customerId, @Nullable String key) {
    metrics.track(ReservationMetrics.Operation.BOOK);
    requireCustomer(customerId);
    // Merchant mutations use the same restaurant → offer lock order.
    boolean restaurantAvailable = offers.lockRestaurantForReservation(input.offerId());
    // The row lock protects stock, quota and the current price.
    Offer offer = offers.lockForReservation(input.offerId());
    if (key != null) {
      var previous = replay(input, customerId, key);
      if (previous.isPresent()) return previous.get();
    }
    if (!restaurantAvailable) {
      throw error(HttpStatus.CONFLICT, "Заведение временно недоступно.");
    }
    Instant now = clock.instant();
    offer.requireAvailable(input.quantity(), now);
    // The offer row lock also serializes this aggregate check for the same offer.
    if (reservations.portionsForCustomer(offer.id(), customerId) + input.quantity() > 3) {
      throw error(
          HttpStatus.TOO_MANY_REQUESTS, "Не больше трёх порций одного предложения на покупателя.");
    }
    var quote = pricing.quote(offer.pricingContext());
    Integer expected = input.expectedUnitPrice();
    if (expected != null && expected != quote.unitPrice()) {
      var changed = conflict("PRICE_CHANGED", "Цена изменилась. Подтвердите новую цену.");
      changed.getBody().setProperty("currentUnitPrice", quote.unitPrice());
      throw changed;
    }
    offer.reserve(input.quantity(), quote.evaluatedAt());
    var reservation =
        reservations.save(
            new Reservation(
                offer, input.quantity(), quote.unitPrice(), now, customerId, key, expected));
    activity.reservation(Type.CONFIRMED, reservation.id(), now, now);
    Instant reminder = offer.pickupStartsAt().isAfter(now) ? offer.pickupStartsAt() : now;
    activity.reservation(Type.PICKUP_REMINDER, reservation.id(), now, reminder);
    activity.reservation(Type.EXPIRED, reservation.id(), now, offer.endsAt());
    return ReservationView.from(reservation, now);
  }

  Optional<ReservationView> replay(ReservationInput input, String customerId, String key) {
    requireCustomer(customerId);
    return reservations
        .findByKey(customerId, key)
        .map(
            previous -> {
              if (!previous.matches(input)) {
                throw conflict(
                    "IDEMPOTENCY_KEY_REUSED", "Этот ключ уже использован для другого запроса.");
              }
              return ReservationView.from(previous, clock.instant());
            });
  }

  public ReservationView reservation(UUID id, String customerId) {
    requireCustomer(customerId);
    return ReservationView.from(
        reservations.findOwned(id, customerId).orElseThrow(ReservationService::notFound),
        clock.instant());
  }

  public List<ReservationView> listOwned(String customerId) {
    requireCustomer(customerId);
    Instant now = clock.instant();
    return reservations.findAllOwned(customerId).stream()
        .map(item -> ReservationView.from(item, now))
        .toList();
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public PageResponse<ReservationView> pageOwned(String customerId, int page, int size) {
    requireCustomer(customerId);
    var result = reservations.pageOwned(customerId, PageRequest.of(page, size));
    Instant now = clock.instant();
    return new PageResponse<>(
        result.map(item -> ReservationView.from(item, now)).getContent(),
        page,
        size,
        result.getTotalElements());
  }

  @Transactional
  public ReservationView cancel(UUID id, String customerId) {
    metrics.track(ReservationMetrics.Operation.CANCEL);
    requireCustomer(customerId);
    String offerId =
        reservations.findOwnedOfferId(id, customerId).orElseThrow(ReservationService::notFound);
    Offer offer = offers.lockForReservation(offerId);
    Reservation reservation =
        reservations.findOwned(id, customerId).orElseThrow(ReservationService::notFound);
    Instant now = clock.instant();
    if (!offer.endsAt().isAfter(now)) {
      throw error(HttpStatus.CONFLICT, "Срок предложения уже истёк.");
    }
    reservation.cancel(now);
    offer.restore(reservation.quantity());
    activity.reservation(Type.CANCELLED, id, now, now);
    return ReservationView.from(reservation, now);
  }

  @Transactional
  public ReservationView markPickedUp(UUID id) {
    String offerId = reservations.findOfferId(id).orElseThrow(ReservationService::notFound);
    Offer offer = offers.lockForReservation(offerId);
    if (offer.restaurantId() != null)
      throw error(HttpStatus.CONFLICT, "Для этой брони нужен код получения.");
    Reservation reservation =
        reservations.findWithOffer(id).orElseThrow(ReservationService::notFound);
    Instant now = clock.instant();
    reservation.markPickedUp(now);
    activity.reservation(Type.PICKED_UP, id, now, now);
    audit.record(
        AuditLog.LEGACY_ACTOR,
        "LEGACY_PICKUP",
        "RESERVATION",
        id.toString(),
        null,
        "ACTIVE → PICKED_UP");
    return ReservationView.from(reservation, now);
  }

  @Transactional
  public PickupCodeView pickupCode(UUID id, String customerId) {
    requireCustomer(customerId);
    String offerId =
        reservations.findOwnedOfferId(id, customerId).orElseThrow(ReservationService::notFound);
    Offer offer = offers.lockForReservation(offerId);
    if (offer.restaurantId() == null) throw notFound();
    var reservation =
        reservations.findOwned(id, customerId).orElseThrow(ReservationService::notFound);
    return new PickupCodeView(reservation.issuePickupCode(clock.instant()));
  }

  private static org.springframework.web.server.ResponseStatusException notFound() {
    return error(HttpStatus.NOT_FOUND, "Бронь не найдена.");
  }
}

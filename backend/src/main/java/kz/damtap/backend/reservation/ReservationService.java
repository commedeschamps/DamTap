package kz.damtap.backend.reservation;

import static kz.damtap.backend.shared.BusinessErrors.*;

import java.time.Clock;
import java.time.Instant;
import java.util.*;
import kz.damtap.backend.offer.Offer;
import kz.damtap.backend.offer.OfferService;
import kz.damtap.backend.reservation.ReservationModels.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ReservationService {
  private final OfferService offers;
  private final ReservationRepository reservations;
  private final Clock clock;
  private final ReservationMetrics metrics;
  private final kz.damtap.backend.pricing.PricingService pricing;

  public ReservationService(
      OfferService offers,
      ReservationRepository reservations,
      Clock clock,
      kz.damtap.backend.pricing.PricingService pricing,
      ReservationMetrics metrics) {
    this.offers = offers;
    this.reservations = reservations;
    this.clock = clock;
    this.pricing = pricing;
    this.metrics = metrics;
  }

  @Transactional
  public ReservationView reserve(ReservationInput input, String customerId) {
    metrics.track();
    requireCustomer(customerId);
    // A database row lock serializes concurrent reservations of the same offer.
    Offer offer = offers.lockForReservation(input.offerId());
    Instant now = clock.instant();
    offer.requireAvailable(input.quantity(), now);
    // The offer row lock also serializes this aggregate check for the same offer.
    if (reservations.portionsForCustomer(offer.id(), customerId) + input.quantity() > 3) {
      throw error(
          HttpStatus.TOO_MANY_REQUESTS, "Не больше трёх порций одного предложения на покупателя.");
    }
    var quote = pricing.quote(offer.pricingContext());
    offer.reserve(input.quantity(), quote.evaluatedAt());
    return ReservationView.from(
        reservations.save(
            new Reservation(offer, input.quantity(), quote.unitPrice(), now, customerId)));
  }

  public ReservationView reservation(UUID id, String customerId) {
    requireCustomer(customerId);
    return ReservationView.from(
        reservations.findOwned(id, customerId).orElseThrow(ReservationService::notFound));
  }

  public List<ReservationView> listOwned(String customerId) {
    requireCustomer(customerId);
    return reservations.findAllOwned(customerId).stream().map(ReservationView::from).toList();
  }

  @Transactional
  public ReservationView cancel(UUID id, String customerId) {
    metrics.track();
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
    return ReservationView.from(reservation);
  }

  @Transactional
  public ReservationView markPickedUp(UUID id) {
    String offerId = reservations.findOfferId(id).orElseThrow(ReservationService::notFound);
    offers.lockForReservation(offerId);
    Reservation reservation =
        reservations.findWithOffer(id).orElseThrow(ReservationService::notFound);
    reservation.markPickedUp(clock.instant());
    return ReservationView.from(reservation);
  }

  private static RuntimeException notFound() {
    return error(HttpStatus.NOT_FOUND, "Бронь не найдена.");
  }
}

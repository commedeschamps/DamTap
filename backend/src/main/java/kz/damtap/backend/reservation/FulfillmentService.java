package kz.damtap.backend.reservation;

import static kz.damtap.backend.shared.BusinessErrors.error;

import java.time.Clock;
import java.util.UUID;
import kz.damtap.backend.offer.OfferService;
import kz.damtap.backend.operations.RestaurantOperations;
import kz.damtap.backend.reservation.ReservationModels.PartnerReservation;
import kz.damtap.backend.reservation.ReservationModels.PartnerStatus;
import kz.damtap.backend.restaurant.RestaurantService;
import kz.damtap.backend.shared.CustomerActivity;
import kz.damtap.backend.shared.CustomerActivity.Type;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
class FulfillmentService {
  private final RestaurantService restaurants;
  private final OfferService offers;
  private final ReservationRepository reservations;
  private final ReservationMetrics metrics;
  private final Clock clock;
  private final RestaurantOperations operations;
  private final CustomerActivity activity;

  FulfillmentService(
      RestaurantService restaurants,
      OfferService offers,
      ReservationRepository reservations,
      ReservationMetrics metrics,
      Clock clock,
      RestaurantOperations operations,
      CustomerActivity activity) {
    this.restaurants = restaurants;
    this.offers = offers;
    this.reservations = reservations;
    this.metrics = metrics;
    this.clock = clock;
    this.operations = operations;
    this.activity = activity;
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  PageResponse<PartnerReservation> list(
      UUID restaurant,
      String subject,
      @Nullable UUID locationId,
      @Nullable PartnerStatus status,
      boolean pickupOrder,
      int page,
      int size) {
    restaurants.requireMember(restaurant, subject);
    if (locationId != null) restaurants.location(restaurant, locationId);
    var now = clock.instant();
    var stored =
        status == null || status == PartnerStatus.EXPIRED
            ? ReservationStatus.ACTIVE
            : ReservationStatus.valueOf(status.name());
    var result =
        reservations.pageRestaurant(
            restaurant,
            locationId,
            status == null,
            stored,
            status == PartnerStatus.EXPIRED,
            now,
            pickupOrder,
            PageRequest.of(page, size));
    return new PageResponse<>(
        result.map(item -> PartnerReservation.from(item, now)).getContent(),
        page,
        size,
        result.getTotalElements());
  }

  @Transactional
  PartnerReservation pickup(UUID restaurant, String subject, UUID id, String code) {
    var reservation = lock(restaurant, subject, id);
    metrics.track(ReservationMetrics.Operation.PICKUP);
    var now = clock.instant();
    reservation.confirmPickup(now, code);
    activity.reservation(Type.PICKED_UP, id, now, now);
    return PartnerReservation.from(reservation, now);
  }

  @Transactional
  PartnerReservation noShow(UUID restaurant, String subject, UUID id) {
    var reservation = lock(restaurant, subject, id);
    operations.requireOpen(restaurant, reservation.offer().pickupStartsAt());
    metrics.track(ReservationMetrics.Operation.NO_SHOW);
    var now = clock.instant();
    reservation.recordNoShow(now);
    return PartnerReservation.from(reservation, now);
  }

  Reservation lock(UUID restaurant, String subject, UUID id) {
    restaurants.lockMember(restaurant, subject);
    String offerId =
        reservations
            .findOfferIdForRestaurant(id, restaurant)
            .orElseThrow(FulfillmentService::missing);
    offers.lockForReservation(offerId);
    return reservations.findWithOffer(id).orElseThrow(FulfillmentService::missing);
  }

  private static RuntimeException missing() {
    return error(HttpStatus.NOT_FOUND, "Бронь не найдена.");
  }
}

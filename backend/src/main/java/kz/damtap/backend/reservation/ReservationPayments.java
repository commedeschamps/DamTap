package kz.damtap.backend.reservation;

import static kz.damtap.backend.shared.BusinessErrors.error;

import java.time.Clock;
import java.util.UUID;
import kz.damtap.backend.operations.RestaurantOperations;
import kz.damtap.backend.reservation.ReservationModels.PaymentInput;
import kz.damtap.backend.reservation.ReservationModels.PaymentRevision;
import kz.damtap.backend.restaurant.RestaurantService;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
class ReservationPayments {
  private final RestaurantService restaurants;
  private final FulfillmentService fulfillment;
  private final ReservationRepository reservations;
  private final ReservationPaymentRepository payments;
  private final Clock clock;
  private final RestaurantOperations operations;

  ReservationPayments(
      RestaurantService restaurants,
      FulfillmentService fulfillment,
      ReservationRepository reservations,
      ReservationPaymentRepository payments,
      Clock clock,
      RestaurantOperations operations) {
    this.restaurants = restaurants;
    this.fulfillment = fulfillment;
    this.reservations = reservations;
    this.payments = payments;
    this.clock = clock;
    this.operations = operations;
  }

  @Transactional
  PaymentRevision record(UUID restaurant, String subject, UUID id, PaymentInput input) {
    var order = fulfillment.lock(restaurant, subject, id);
    var existing = payments.findByReservationIdAndRequestId(id, input.requestId());
    if (existing.isPresent()) {
      if (!existing.get().matches(subject, input)) {
        throw error(HttpStatus.CONFLICT, "Ключ запроса уже использован для другой операции.");
      }
      return existing.get().view();
    }
    operations.requireOpen(restaurant, order.offer().pickupStartsAt());
    if (order.status() != ReservationStatus.PICKED_UP) {
      throw error(HttpStatus.CONFLICT, "Сначала подтвердите выдачу по коду.");
    }
    if (order.paymentRevision() != input.expectedRevision()) {
      throw error(HttpStatus.CONFLICT, "Запись об оплате изменилась. Обновите страницу.");
    }
    if (order.paymentRevision() > 0 && input.reason() == null) {
      throw error(HttpStatus.BAD_REQUEST, "Укажите причину исправления оплаты.");
    }
    var change = new ReservationPaymentEvent(id, subject, input, clock.instant());
    order.recordPayment(change.view());
    return payments.save(change).view();
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  PageResponse<PaymentRevision> history(
      UUID restaurant, String subject, UUID id, int page, int size) {
    restaurants.requireMember(restaurant, subject);
    if (reservations.findOfferIdForRestaurant(id, restaurant).isEmpty()) {
      throw error(HttpStatus.NOT_FOUND, "Бронь не найдена.");
    }
    var result = payments.findByReservationIdOrderByRevisionDesc(id, PageRequest.of(page, size));
    return new PageResponse<>(
        result.map(ReservationPaymentEvent::view).getContent(),
        page,
        size,
        result.getTotalElements());
  }
}

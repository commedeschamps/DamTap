package kz.damtap.backend.operations;

import static kz.damtap.backend.operations.CloseoutReadModel.ZONE;
import static kz.damtap.backend.shared.BusinessErrors.error;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import kz.damtap.backend.operations.OperationsModels.*;
import kz.damtap.backend.restaurant.RestaurantService;
import org.springframework.http.HttpStatus;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RestaurantOperations {
  private static final Orders EMPTY = new Orders(0, 0, 0, 0, 0, 0, 0, 0, 0);

  private final RestaurantService restaurants;
  private final CloseoutReadModel read;
  private final RestaurantDayEventRepository days;
  private final OfferReconciliationRepository counts;
  private final OfferStockMovementRepository stock;
  private final Clock clock;

  RestaurantOperations(
      RestaurantService restaurants,
      CloseoutReadModel read,
      RestaurantDayEventRepository days,
      OfferReconciliationRepository counts,
      OfferStockMovementRepository stock,
      Clock clock) {
    this.restaurants = restaurants;
    this.read = read;
    this.days = days;
    this.counts = counts;
    this.stock = stock;
    this.clock = clock;
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  DayView day(UUID restaurant, String subject, LocalDate day) {
    restaurants.requireMember(restaurant, subject);
    validateDate(day);
    var now = clock.instant();
    var history =
        days.findTop20ByRestaurantIdAndTradingDayOrderByRevisionDesc(restaurant, day).stream()
            .map(RestaurantDayEvent::view)
            .toList();
    var latest = history.isEmpty() ? null : history.get(0);
    var offers = read.offers(restaurant, day, now);
    var totals = offers.stream().map(DayOffer::orders).reduce(EMPTY, Orders::plus);
    return new DayView(
        day,
        ZONE.getId(),
        revision(latest),
        closed(latest),
        !closed(latest) && ready(day, now, offers),
        totals,
        offers,
        read.publications(restaurant, day),
        history);
  }

  @Transactional
  DayEvent confirm(UUID restaurant, String subject, LocalDate day, DayInput input) {
    restaurants.lockMember(restaurant, subject);
    validateDate(day);
    var latest = latest(restaurant, day);
    requireRevision(input.expectedRevision(), revision(latest));
    requireOpen(latest);
    var now = clock.instant();
    if (!ready(day, now, read.offers(restaurant, day, now))) {
      throw error(HttpStatus.CONFLICT, "Завершите выдачу и проверьте оплату и сверку остатков.");
    }
    return days.save(
            new RestaurantDayEvent(
                restaurant, day, input.expectedRevision() + 1, true, subject, input.reason(), now))
        .view();
  }

  @Transactional
  DayEvent reopen(UUID restaurant, String subject, LocalDate day, DayInput input) {
    restaurants.lockOwner(restaurant, subject);
    validateDate(day);
    var latest = latest(restaurant, day);
    requireRevision(input.expectedRevision(), revision(latest));
    if (!closed(latest)) throw error(HttpStatus.CONFLICT, "Торговый день открыт.");
    requireReason(input.reason());
    return days.save(
            new RestaurantDayEvent(
                restaurant,
                day,
                input.expectedRevision() + 1,
                false,
                subject,
                input.reason(),
                clock.instant()))
        .view();
  }

  @Transactional
  CountView reconcile(
      UUID restaurant, String subject, LocalDate day, String offerId, CountInput input) {
    restaurants.lockMember(restaurant, subject);
    validateDate(day);
    requireOpen(latest(restaurant, day));
    var now = clock.instant();
    var offer =
        read.offer(restaurant, day, now, offerId)
            .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Предложение не найдено в этом дне."));
    if (offer.openWindow() || offer.orders().active() > 0) {
      throw error(HttpStatus.CONFLICT, "Завершите выдачу по предложению перед сверкой.");
    }
    var previous = offer.count();
    requireRevision(input.expectedRevision(), previous == null ? 0 : previous.revision());
    if (previous != null) requireReason(input.reason());
    validateDisposition(input);
    return counts.save(new OfferReconciliation(offerId, subject, input, now)).view();
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public void requireOpen(UUID restaurant, Instant pickupStartsAt) {
    requireOpen(latest(restaurant, pickupStartsAt.atZone(ZONE).toLocalDate()));
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public void recordStockMovement(
      String offerId, int delta, String actor, @Nullable String reason, Instant recordedAt) {
    if (delta != 0) stock.save(new OfferStockMovement(offerId, delta, actor, recordedAt, reason));
  }

  @Nullable
  private DayEvent latest(UUID restaurant, LocalDate day) {
    return days.findFirstByRestaurantIdAndTradingDayOrderByRevisionDesc(restaurant, day)
        .map(RestaurantDayEvent::view)
        .orElse(null);
  }

  private static boolean ready(LocalDate day, Instant now, List<DayOffer> offers) {
    return !day.isAfter(now.atZone(ZONE).toLocalDate())
        && !offers.isEmpty()
        && offers.stream().allMatch(offer -> offer.gaps().isEmpty());
  }

  private static void validateDate(LocalDate day) {
    if (day.getYear() < 1 || day.getYear() > 9999) {
      throw error(HttpStatus.BAD_REQUEST, "Выберите допустимую дату.");
    }
  }

  private static boolean closed(@Nullable DayEvent day) {
    return day != null && day.closed();
  }

  private static int revision(@Nullable DayEvent day) {
    return day == null ? 0 : day.revision();
  }

  private static void requireOpen(@Nullable DayEvent day) {
    if (closed(day))
      throw error(HttpStatus.CONFLICT, "Торговый день закрыт. Для исправлений откройте его снова.");
  }

  private static void requireReason(@Nullable String reason) {
    if (reason == null) throw error(HttpStatus.BAD_REQUEST, "Укажите причину исправления.");
  }

  private static void requireRevision(int expected, int actual) {
    if (expected != actual) {
      throw error(HttpStatus.CONFLICT, "Данные изменились. Обновите страницу перед сохранением.");
    }
  }

  private static void validateDisposition(CountInput input) {
    if (input.other() > 0 && input.otherNote() == null) {
      throw error(HttpStatus.BAD_REQUEST, "Укажите, что произошло с порциями в строке «Другое».");
    }
    if (input.discarded() == 0 && input.wasteGrams() != null) {
      throw error(HttpStatus.BAD_REQUEST, "Укажите вес только для списанных порций.");
    }
  }
}

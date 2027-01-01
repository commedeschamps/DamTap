package kz.damtap.backend.analytics;

import static kz.damtap.backend.shared.BusinessErrors.error;

import java.time.Clock;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import java.util.stream.Collectors;
import kz.damtap.backend.analytics.AnalyticsModels.*;
import kz.damtap.backend.restaurant.RestaurantService;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
class AnalyticsService {
  private static final ZoneId ZONE = ZoneId.of("Asia/Almaty");
  private static final int MAX_DAYS = 366;
  private final RestaurantService restaurants;
  private final AnalyticsRepository analytics;
  private final OperationalAnalyticsRepository operations;
  private final Clock clock;

  AnalyticsService(
      RestaurantService restaurants,
      AnalyticsRepository analytics,
      OperationalAnalyticsRepository operations,
      Clock clock) {
    this.restaurants = restaurants;
    this.analytics = analytics;
    this.operations = operations;
    this.clock = clock;
  }

  SummaryView summary(UUID restaurant, String subject, PeriodInput input) {
    var query = scope(restaurant, subject, input);
    return new SummaryView(query.period(), analytics.summary(query));
  }

  OperationalAnalytics.Report operations(UUID restaurant, String subject, PeriodInput input) {
    var query = scope(restaurant, subject, input);
    return OperationalAnalytics.Report.of(query.period(), operations.segments(query));
  }

  DailyView daily(UUID restaurant, String subject, PeriodInput input) {
    var query = scope(restaurant, subject, input);
    var byDate =
        analytics.daily(query).stream().collect(Collectors.toMap(DayView::date, DayView::metrics));
    var days =
        input
            .from()
            .datesUntil(input.to())
            .map(date -> new DayView(date, byDate.getOrDefault(date, Metrics.EMPTY)))
            .toList();
    return new DailyView(query.period(), days);
  }

  PageResponse<RankedOfferView> offers(
      UUID restaurant, String subject, PeriodInput input, int page, int size) {
    return analytics.offers(scope(restaurant, subject, input), page, size);
  }

  PageResponse<LocationBreakdownView> locations(
      UUID restaurant, String subject, PeriodInput input, int page, int size) {
    return analytics.locations(scope(restaurant, subject, input), page, size);
  }

  private Query scope(UUID restaurant, String subject, PeriodInput input) {
    restaurants.requireMember(restaurant, subject);
    long days = ChronoUnit.DAYS.between(input.from(), input.to());
    if (days < 1 || days > MAX_DAYS || input.from().getYear() < 1 || input.to().getYear() > 9999) {
      throw error(HttpStatus.BAD_REQUEST, "Укажите период от 1 до 366 дней.");
    }
    var locationId = input.locationId();
    if (locationId != null) restaurants.location(restaurant, locationId);
    return new Query(
        restaurant,
        new PeriodView(input.from(), input.to(), ZONE.getId(), locationId),
        input.from().atStartOfDay(ZONE).toInstant(),
        input.to().atStartOfDay(ZONE).toInstant(),
        clock.instant());
  }
}

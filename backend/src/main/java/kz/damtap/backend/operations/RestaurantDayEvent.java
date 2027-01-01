package kz.damtap.backend.operations;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import kz.damtap.backend.operations.OperationsModels.DayEvent;
import org.springframework.lang.Nullable;

@Entity
@Table(
    name = "restaurant_day_events",
    uniqueConstraints =
        @UniqueConstraint(columnNames = {"restaurant_id", "trading_day", "revision"}))
class RestaurantDayEvent {
  @Id private UUID id;

  @Column(nullable = false)
  private UUID restaurantId;

  @Column(nullable = false)
  private LocalDate tradingDay;

  @Column(nullable = false)
  private int revision;

  @Column(nullable = false)
  private boolean closed;

  @Nullable
  @Column(length = 200)
  private String reason;

  @Column(nullable = false, length = 200)
  private String actor;

  @Column(nullable = false)
  private Instant recordedAt;

  protected RestaurantDayEvent() {}

  RestaurantDayEvent(
      UUID restaurant,
      LocalDate day,
      int revision,
      boolean closed,
      String actor,
      @Nullable String reason,
      Instant recordedAt) {
    this.id = UUID.randomUUID();
    this.restaurantId = restaurant;
    this.tradingDay = day;
    this.revision = revision;
    this.closed = closed;
    this.actor = actor;
    this.reason = reason;
    this.recordedAt = recordedAt;
  }

  DayEvent view() {
    return new DayEvent(revision, closed, recordedAt, reason);
  }
}

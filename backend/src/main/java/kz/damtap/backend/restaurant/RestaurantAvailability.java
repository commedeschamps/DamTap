package kz.damtap.backend.restaurant;

import java.util.UUID;
import org.springframework.lang.Nullable;

public interface RestaurantAvailability {
  boolean isActive(@Nullable UUID restaurantId);

  /** Holds the restaurant lock in the caller's transaction until it completes. */
  boolean lockForNewReservation(@Nullable UUID restaurantId);
}

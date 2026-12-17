package kz.damtap.backend.restaurant;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

interface RestaurantLocationRepository extends JpaRepository<RestaurantLocation, UUID> {
  Optional<RestaurantLocation> findByRestaurantIdAndId(UUID restaurantId, UUID id);

  Page<RestaurantLocation> findByRestaurantIdOrderByNameAscIdAsc(
      UUID restaurantId, Pageable pageable);
}

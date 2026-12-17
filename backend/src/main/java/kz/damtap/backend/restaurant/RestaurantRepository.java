package kz.damtap.backend.restaurant;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;

interface RestaurantRepository extends JpaRepository<Restaurant, UUID> {
  Optional<Restaurant> findByApplicationId(UUID applicationId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select r from Restaurant r where r.id = :id")
  Optional<Restaurant> lockById(UUID id);

  @Query(
      value =
          """
      select new kz.damtap.backend.restaurant.RestaurantModels$RestaurantView(r.id, r.name, cast(m.role as string))
      from Restaurant r join RestaurantMember m on m.restaurantId = r.id
      where m.subject = :subject order by r.name, r.id
      """,
      countQuery = "select count(m) from RestaurantMember m where m.subject = :subject")
  Page<RestaurantModels.RestaurantView> findOwned(String subject, Pageable pageable);
}

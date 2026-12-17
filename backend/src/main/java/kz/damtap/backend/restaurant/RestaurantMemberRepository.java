package kz.damtap.backend.restaurant;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

interface RestaurantMemberRepository extends JpaRepository<RestaurantMember, UUID> {
  Optional<RestaurantMember> findByRestaurantIdAndSubject(UUID restaurantId, String subject);

  Page<RestaurantMember> findByRestaurantIdOrderBySubject(UUID restaurantId, Pageable pageable);
}

package kz.damtap.backend.offer;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OfferRepository extends JpaRepository<Offer, String> {
  Page<Offer> findByRestaurantIdOrderByCreatedAtDescIdDesc(UUID restaurantId, Pageable pageable);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select o from Offer o where o.restaurantId = :restaurant and o.id = :id")
  Optional<Offer> lockOwned(UUID restaurant, String id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select o from Offer o where o.id = :id")
  Optional<Offer> findForReservation(@Param("id") String id);
}

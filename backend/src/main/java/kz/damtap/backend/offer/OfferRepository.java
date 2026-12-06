package kz.damtap.backend.offer;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OfferRepository extends JpaRepository<Offer, String> {
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select o from Offer o where o.id = :id")
  Optional<Offer> findForReservation(@Param("id") String id);
}

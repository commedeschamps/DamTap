package kz.damtap.backend.offer;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface OfferPhotoRepository extends JpaRepository<OfferPhoto, UUID> {
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select p from OfferPhoto p where p.id = :id")
  Optional<OfferPhoto> lockById(UUID id);

  @Query(
      value =
          """
      SELECT CAST(p.id AS varchar) FROM offer_photos p WHERE p.created_at < :cutoff
        AND NOT EXISTS (SELECT 1 FROM offers o
                        WHERE o.image = '/api/offer-photos/' || CAST(p.id AS varchar) || '.jpg')
      ORDER BY p.created_at, p.id
      """,
      nativeQuery = true)
  List<String> unused(Instant cutoff, Pageable batch);
}

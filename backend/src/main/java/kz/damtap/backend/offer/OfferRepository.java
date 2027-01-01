package kz.damtap.backend.offer;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.Nullable;

public interface OfferRepository extends JpaRepository<Offer, String> {
  boolean existsByImage(String image);

  @Query(
      value =
          """
      SELECT EXISTS (SELECT 1 FROM offers o JOIN restaurants r ON r.id = o.restaurant_id
                     WHERE o.restaurant_id = :restaurant AND o.image = :image
                       AND o.publication_state = 'PUBLISHED' AND NOT r.suspended)
      """,
      nativeQuery = true)
  boolean hasPublicPhoto(UUID restaurant, String image);

  @Query("select o.restaurantId from Offer o where o.id = :id")
  Optional<UUID> restaurantForOffer(String id);

  @Query(
      """
      select o from Offer o where o.restaurantId = :restaurant
      and (cast(:locationId as uuid) is null or o.locationId = :locationId)
      order by o.createdAt desc, o.id desc
      """)
  Page<Offer> pageRestaurant(UUID restaurant, @Nullable UUID locationId, Pageable pageable);

  @Query(
      """
      select o from Offer o where o.restaurantId = :restaurant
        and o.publicationState = kz.damtap.backend.offer.Offer.PublicationState.PUBLISHED
        and o.quantityLeft > 0 and o.endsAt > :now order by o.endsAt, o.id
      """)
  Page<Offer> currentRestaurant(UUID restaurant, Instant now, Pageable pageable);

  @Query(
      """
      select o.image from Offer o where o.restaurantId = :restaurant
        and o.publicationState = kz.damtap.backend.offer.Offer.PublicationState.PUBLISHED
        and o.image like '/api/offer-photos/%'
      group by o.image order by max(o.publishedAt) desc, o.image
      """)
  List<String> restaurantPhotos(UUID restaurant, Pageable pageable);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select o from Offer o where o.restaurantId = :restaurant and o.id = :id")
  Optional<Offer> lockOwned(UUID restaurant, String id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select o from Offer o where o.id = :id")
  Optional<Offer> findForReservation(@Param("id") String id);
}

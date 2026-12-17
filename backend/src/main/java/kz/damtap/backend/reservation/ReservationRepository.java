package kz.damtap.backend.reservation;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ReservationRepository extends JpaRepository<Reservation, UUID> {
  @Query(
      "select r from Reservation r join fetch r.offer where r.id = :id and r.customerId = :customerId")
  Optional<Reservation> findOwned(@Param("id") UUID id, @Param("customerId") String customerId);

  @Query(
      "select r from Reservation r join fetch r.offer where r.customerId = :customerId order by r.createdAt desc, r.id desc")
  List<Reservation> findAllOwned(@Param("customerId") String customerId);

  @Query(
      value =
          """
          select r from Reservation r join fetch r.offer where r.customerId = :customerId
          order by r.createdAt desc, r.id desc
          """,
      countQuery = "select count(r) from Reservation r where r.customerId = :customerId")
  Page<Reservation> pageOwned(@Param("customerId") String customerId, Pageable pageable);

  @Query(
      """
      select r from Reservation r join fetch r.offer
      where r.customerId = :customerId and r.idempotencyKey = :key
      """)
  Optional<Reservation> findByKey(@Param("customerId") String customerId, @Param("key") String key);

  @Query("select r.offer.id from Reservation r where r.id = :id and r.customerId = :customerId")
  Optional<String> findOwnedOfferId(@Param("id") UUID id, @Param("customerId") String customerId);

  @Query("select r.offer.id from Reservation r where r.id = :id")
  Optional<String> findOfferId(@Param("id") UUID id);

  @Query("select r from Reservation r join fetch r.offer where r.id = :id")
  Optional<Reservation> findWithOffer(@Param("id") UUID id);

  @Query(
      "select coalesce(sum(r.quantity), 0) from Reservation r where r.offer.id = :offerId and r.customerId = :customerId and r.status <> kz.damtap.backend.reservation.ReservationStatus.CANCELLED")
  long portionsForCustomer(
      @Param("offerId") String offerId, @Param("customerId") String customerId);

  @Query(
      "select r.offer.id from Reservation r where r.id = :id and r.offer.restaurantId = :restaurant")
  Optional<String> findOfferIdForRestaurant(UUID id, UUID restaurant);

  @Query(
      value =
          """
      select r from Reservation r join fetch r.offer where r.offer.restaurantId = :restaurant
      order by r.createdAt desc, r.id desc
      """,
      countQuery = "select count(r) from Reservation r where r.offer.restaurantId = :restaurant")
  Page<Reservation> pageRestaurant(UUID restaurant, Pageable pageable);
}

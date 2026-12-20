package kz.damtap.backend.reservation;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.Nullable;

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

  String RESTAURANT_FILTERS =
      """
      where r.offer.restaurantId = :restaurant
        and (cast(:locationId as uuid) is null or r.offer.locationId = :locationId)
        and (:allStatuses = true or (r.status = :stored and
          ((:expired = true and r.offer.endsAt <= :now)
            or (:expired = false and (:stored <> kz.damtap.backend.reservation.ReservationStatus.ACTIVE
              or r.offer.endsAt > :now)))))
      """;

  @Query(
      value =
          "select r from Reservation r join fetch r.offer "
              + RESTAURANT_FILTERS
              + """
          order by case when :pickupOrder = true then r.offer.pickupStartsAt end,
            r.createdAt desc, r.id desc
          """,
      countQuery = "select count(r) from Reservation r " + RESTAURANT_FILTERS)
  Page<Reservation> pageRestaurant(
      UUID restaurant,
      @Nullable UUID locationId,
      boolean allStatuses,
      ReservationStatus stored,
      boolean expired,
      Instant now,
      boolean pickupOrder,
      Pageable pageable);
}

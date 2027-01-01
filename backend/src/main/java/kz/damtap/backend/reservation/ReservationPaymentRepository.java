package kz.damtap.backend.reservation;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

interface ReservationPaymentRepository extends JpaRepository<ReservationPaymentEvent, UUID> {
  Optional<ReservationPaymentEvent> findByReservationIdAndRequestId(
      UUID reservationId, UUID requestId);

  Page<ReservationPaymentEvent> findByReservationIdOrderByRevisionDesc(
      UUID reservationId, Pageable page);
}

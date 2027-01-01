package kz.damtap.backend.reservation;

import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name = "reservation_disputes")
class ReservationDispute {
  @Id UUID reservationId;

  @Column(nullable = false, length = 8)
  String status;

  protected ReservationDispute() {}

  ReservationDispute(UUID reservationId) {
    this.reservationId = reservationId;
    this.status = "OPEN";
  }
}

package kz.damtap.backend.reservation;

import static kz.damtap.backend.shared.BusinessErrors.error;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import kz.damtap.backend.offer.Offer;
import org.springframework.http.HttpStatus;

@Entity
@Table(name = "reservations")
public class Reservation {
  @Id private UUID id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "offer_id", nullable = false)
  private Offer offer;

  @Column(length = 200)
  private String customerId; // Null for legacy anonymous records; those are not publicly readable.

  private int quantity;
  // Snapshot the server's price when the reservation is made (whole KZT).
  private int unitPrice;

  @Column(nullable = false)
  private Instant createdAt;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private ReservationStatus status;

  private Instant cancelledAt;
  private Instant pickedUpAt;

  protected Reservation() {}

  public Reservation(
      Offer offer, int quantity, int confirmedUnitPrice, Instant now, String customerId) {
    if (quantity < 1 || quantity > 3 || confirmedUnitPrice < 1 || confirmedUnitPrice > 1_000_000)
      throw new IllegalArgumentException("Invalid confirmed quantity or price");
    id = UUID.randomUUID();
    this.customerId = customerId;
    this.offer = offer;
    this.quantity = quantity;
    unitPrice = confirmedUnitPrice;
    createdAt = now;
    status = ReservationStatus.ACTIVE;
  }

  public UUID id() {
    return id;
  }

  public Offer offer() {
    return offer;
  }

  public String customerId() {
    return customerId;
  }

  public int quantity() {
    return quantity;
  }

  public int unitPrice() {
    return unitPrice;
  }

  public Instant createdAt() {
    return createdAt;
  }

  public ReservationStatus status() {
    return status;
  }

  public Instant cancelledAt() {
    return cancelledAt;
  }

  public Instant pickedUpAt() {
    return pickedUpAt;
  }

  public void cancel(Instant now) {
    if (status != ReservationStatus.ACTIVE) {
      throw error(HttpStatus.CONFLICT, "Бронь нельзя отменить в текущем статусе.");
    }
    status = ReservationStatus.CANCELLED;
    cancelledAt = Objects.requireNonNull(now);
  }

  public void markPickedUp(Instant now) {
    if (status != ReservationStatus.ACTIVE) {
      throw error(HttpStatus.CONFLICT, "Бронь нельзя отметить выданной в текущем статусе.");
    }
    status = ReservationStatus.PICKED_UP;
    pickedUpAt = Objects.requireNonNull(now);
  }
}

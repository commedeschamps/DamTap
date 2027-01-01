package kz.damtap.backend.reservation;

import static kz.damtap.backend.shared.BusinessErrors.error;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import kz.damtap.backend.offer.Offer;
import org.springframework.http.HttpStatus;
import org.springframework.lang.Nullable;

@Entity
@Table(
    name = "reservations",
    uniqueConstraints =
        @UniqueConstraint(
            name = "reservations_customer_idempotency_key",
            columnNames = {"customer_id", "idempotency_key"}))
public class Reservation {
  @Id private UUID id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "offer_id", nullable = false)
  private Offer offer;

  @Column(length = 200)
  @Nullable
  private String customerId; // Null for legacy anonymous records; those are not publicly readable.

  @Column(length = 64, updatable = false)
  @Nullable
  private String idempotencyKey;

  @Column(updatable = false)
  @Nullable
  private Integer expectedUnitPrice;

  private int quantity;

  // Snapshot the server's price when the reservation is made (whole KZT).
  @Column(updatable = false)
  private int unitPrice;

  @Column(nullable = false)
  private Instant createdAt;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private ReservationStatus status;

  @Nullable private Instant cancelledAt;
  @Nullable private Instant pickedUpAt;
  @Nullable private Instant noShowAt;
  @Nullable private Integer paidAmountKzt;
  @Nullable private Instant paidRecordedAt;
  @Nullable private Integer paymentRevision;

  @Column(length = 64)
  @Nullable
  private String pickupCodeHash;

  protected Reservation() {}

  public Reservation(
      Offer offer,
      int quantity,
      int confirmedUnitPrice,
      Instant now,
      String customerId,
      @Nullable String idempotencyKey,
      @Nullable Integer expectedUnitPrice) {
    if (quantity < 1 || quantity > 3 || confirmedUnitPrice < 1 || confirmedUnitPrice > 1_000_000)
      throw new IllegalArgumentException("Invalid confirmed quantity or price");
    id = UUID.randomUUID();
    this.customerId = customerId;
    this.idempotencyKey = idempotencyKey;
    this.expectedUnitPrice = expectedUnitPrice;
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

  public @Nullable String customerId() {
    return customerId;
  }

  boolean matches(ReservationModels.ReservationInput input) {
    return offer.id().equals(input.offerId())
        && quantity == input.quantity()
        && Objects.equals(expectedUnitPrice, input.expectedUnitPrice());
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

  @Nullable
  Integer paidAmountKzt() {
    return paidAmountKzt;
  }

  @Nullable
  Instant paidRecordedAt() {
    return paidRecordedAt;
  }

  int paymentRevision() {
    return paymentRevision == null ? 0 : paymentRevision;
  }

  void recordPayment(ReservationModels.PaymentRevision change) {
    paidAmountKzt = change.amountKzt();
    paidRecordedAt = change.recordedAt();
    paymentRevision = change.revision();
  }

  public ReservationStatus status() {
    return status;
  }

  public @Nullable Instant cancelledAt() {
    return cancelledAt;
  }

  public @Nullable Instant pickedUpAt() {
    return pickedUpAt;
  }

  @Nullable
  Instant noShowAt() {
    return noShowAt;
  }

  public void cancel(Instant now) {
    if (status != ReservationStatus.ACTIVE) {
      throw error(HttpStatus.CONFLICT, "Бронь нельзя отменить в текущем статусе.");
    }
    pickupCodeHash = null;
    status = ReservationStatus.CANCELLED;
    cancelledAt = Objects.requireNonNull(now);
  }

  String issuePickupCode(Instant now) {
    requirePickupWindow(now);
    String code = PickupCode.generate();
    pickupCodeHash = PickupCode.hash(code);
    return code;
  }

  void confirmPickup(Instant now, String code) {
    requirePickupWindow(now);
    if (!PickupCode.matches(pickupCodeHash, code)) {
      throw error(HttpStatus.CONFLICT, "Код получения не подходит.");
    }
    markPickedUp(now);
  }

  void recordNoShow(Instant now) {
    if (status != ReservationStatus.ACTIVE || now.isBefore(offer.endsAt()))
      throw error(HttpStatus.CONFLICT, "Бронь пока нельзя отметить как неполученную.");
    status = ReservationStatus.NO_SHOW;
    noShowAt = now;
    pickupCodeHash = null;
  }

  String effectiveStatus(Instant now) {
    if (status == ReservationStatus.ACTIVE
        && offer.restaurantId() != null
        && !now.isBefore(offer.endsAt())) return "EXPIRED";
    return status.name();
  }

  private void requirePickupWindow(Instant now) {
    if (status != ReservationStatus.ACTIVE
        || now.isBefore(offer.pickupStartsAt())
        || !now.isBefore(offer.endsAt()))
      throw error(HttpStatus.CONFLICT, "Получение доступно только в окно выдачи активной брони.");
  }

  public void markPickedUp(Instant now) {
    if (status != ReservationStatus.ACTIVE) {
      throw error(HttpStatus.CONFLICT, "Бронь нельзя отметить выданной в текущем статусе.");
    }
    pickupCodeHash = null;
    status = ReservationStatus.PICKED_UP;
    pickedUpAt = Objects.requireNonNull(now);
  }
}

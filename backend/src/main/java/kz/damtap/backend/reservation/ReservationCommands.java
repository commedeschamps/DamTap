package kz.damtap.backend.reservation;

import kz.damtap.backend.reservation.ReservationModels.ReservationInput;
import kz.damtap.backend.reservation.ReservationModels.ReservationView;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;

@Service
class ReservationCommands {
  private final ReservationService service;

  ReservationCommands(ReservationService service) {
    this.service = service;
  }

  ReservationView reserve(ReservationInput input, String customerId, @Nullable String key) {
    if (key == null) return service.reserve(input, customerId);
    try {
      return service.reserveKeyed(input, customerId, key);
    } catch (DataIntegrityViolationException failure) {
      // Different offer locks can race for the same customer key. Look up the winner
      // after the failed write transaction rolls back, including any stock change.
      return service.replay(input, customerId, key).orElseThrow(() -> failure);
    }
  }
}

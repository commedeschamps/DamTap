package kz.damtap.backend.reservation;

import io.micrometer.core.instrument.*;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.*;

/** Counts actual transaction outcomes, including commit-time failure, without identity labels. */
@Component
class ReservationMetrics {
  private final Counter committed;
  private final Counter rolledBack;

  ReservationMetrics(MeterRegistry registry) {
    committed = registry.counter("damtap.reservation.transactions", "outcome", "committed");
    rolledBack = registry.counter("damtap.reservation.transactions", "outcome", "rolled_back");
  }

  void track() {
    TransactionSynchronizationManager.registerSynchronization(
        new TransactionSynchronization() {
          @Override
          public void afterCompletion(int status) {
            if (status == STATUS_COMMITTED) committed.increment();
            else rolledBack.increment();
          }
        });
  }
}

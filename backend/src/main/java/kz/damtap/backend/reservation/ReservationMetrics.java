package kz.damtap.backend.reservation;

import io.micrometer.core.instrument.*;
import java.util.EnumMap;
import java.util.Locale;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.*;

/** Counts actual transaction outcomes, including commit-time failure, without identity labels. */
@Component
class ReservationMetrics {
  private final Counter committed;
  private final Counter rolledBack;
  private final EnumMap<Operation, Counter> completed = new EnumMap<>(Operation.class);

  enum Operation {
    BOOK,
    CANCEL,
    PICKUP,
    NO_SHOW
  }

  ReservationMetrics(MeterRegistry registry) {
    committed = registry.counter("damtap.reservation.transactions", "outcome", "committed");
    rolledBack = registry.counter("damtap.reservation.transactions", "outcome", "rolled_back");
    for (var operation : Operation.values()) {
      completed.put(
          operation,
          registry.counter(
              "damtap.reservation.operation.committed",
              "operation",
              operation.name().toLowerCase(Locale.ROOT)));
    }
  }

  void track(Operation operation) {
    TransactionSynchronizationManager.registerSynchronization(
        new TransactionSynchronization() {
          @Override
          public void afterCompletion(int status) {
            if (status == STATUS_COMMITTED) {
              committed.increment();
              completed.get(operation).increment();
            } else {
              rolledBack.increment();
            }
          }
        });
  }
}

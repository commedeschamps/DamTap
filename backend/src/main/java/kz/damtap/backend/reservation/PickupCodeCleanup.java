package kz.damtap.backend.reservation;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import java.sql.Timestamp;
import java.time.Clock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@Profile("postgres")
@ConditionalOnProperty(name = "app.pickup-code-cleanup.enabled", havingValue = "true")
@EnableScheduling
public class PickupCodeCleanup {
  private static final Logger LOG = LoggerFactory.getLogger(PickupCodeCleanup.class);
  static final int BATCH_SIZE = 100;

  private final JdbcTemplate database;
  private final Clock clock;
  private final Counter cleared;
  private final Counter failures;

  PickupCodeCleanup(JdbcTemplate database, Clock clock, MeterRegistry registry) {
    this.database = database;
    this.clock = clock;
    cleared = registry.counter("damtap.pickup.cleanup.cleared");
    failures = registry.counter("damtap.pickup.cleanup.failures");
  }

  @Scheduled(
      initialDelayString = "${app.pickup-code-cleanup.delay:PT30S}",
      fixedDelayString = "${app.pickup-code-cleanup.delay:PT30S}")
  public void runBatch() {
    try {
      cleared.increment(clearExpired());
    } catch (DataAccessException failure) {
      failures.increment();
      LOG.atWarn()
          .addKeyValue("failureType", failure.getClass().getSimpleName())
          .log("Pickup-code cleanup will retry at the next interval");
    }
  }

  private int clearExpired() {
    // Lock only reservations. Request writers take the offer lock first, and this batch
    // never takes that lock. A second replica can clear a different unlocked batch.
    return database.update(
        """
        WITH batch AS (
          SELECT r.id FROM reservations r JOIN offers o ON o.id = r.offer_id
          WHERE r.pickup_code_hash IS NOT NULL AND o.restaurant_id IS NOT NULL
            AND o.ends_at <= ?
          ORDER BY r.offer_id, r.id
          LIMIT ? FOR UPDATE OF r SKIP LOCKED
        )
        UPDATE reservations r SET pickup_code_hash = NULL
        FROM batch WHERE r.id = batch.id
        """,
        Timestamp.from(clock.instant()),
        BATCH_SIZE);
  }
}

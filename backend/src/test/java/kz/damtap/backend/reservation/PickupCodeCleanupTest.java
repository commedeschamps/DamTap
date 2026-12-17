package kz.damtap.backend.reservation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;

class PickupCodeCleanupTest {
  @Test
  void aFailedBatchRecoversOnTheNextTickAndOnlyCountsSuccessfulUpdates() {
    var database = mock(JdbcTemplate.class);
    var instant = Instant.parse("2026-12-10T12:00:00Z");
    when(database.update(anyString(), eq(Timestamp.from(instant)), eq(100)))
        .thenThrow(new DataAccessResourceFailureException("fixture"))
        .thenReturn(4, 0);
    var registry = new SimpleMeterRegistry();
    try {
      var cleanup = new PickupCodeCleanup(database, Clock.fixed(instant, ZoneOffset.UTC), registry);
      cleanup.runBatch();
      cleanup.runBatch();
      cleanup.runBatch();
      assertThat(registry.counter("damtap.pickup.cleanup.failures").count()).isEqualTo(1);
      assertThat(registry.counter("damtap.pickup.cleanup.cleared").count()).isEqualTo(4);
    } finally {
      registry.close();
    }
  }
}

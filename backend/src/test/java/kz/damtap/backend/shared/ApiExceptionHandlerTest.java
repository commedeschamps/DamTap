package kz.damtap.backend.shared;

import static org.assertj.core.api.Assertions.assertThat;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.net.SocketException;
import java.sql.SQLException;
import org.junit.jupiter.api.Test;
import org.springframework.orm.jpa.JpaSystemException;

class ApiExceptionHandlerTest {
  @Test
  void classifiesTheSqlStateEvenWhenJpaWrapsAConnectionReset() {
    var registry = new SimpleMeterRegistry();
    try {
      var handler = new ApiExceptionHandler(new DependencyMetrics(registry));
      for (var state : new String[] {"08006", "57P01", "57P02", "57P03", "53300"}) {
        var issue = handler.unexpected(wrapped(state));
        assertThat(issue.getStatus()).isEqualTo(503);
        assertThat(issue.getDetail()).doesNotContain("fixture");
      }
      var rollback =
          new JpaSystemException(
              new org.hibernate.TransactionException(
                  "Rollback failed", new SQLException("Connection is closed")));
      assertThat(handler.unexpected(rollback).getStatus()).isEqualTo(503);
      assertThat(handler.unexpected(wrapped("23505")).getStatus()).isEqualTo(500);
      assertThat(
              registry.counter("damtap.dependency.unavailable", "dependency", "postgres").count())
          .isEqualTo(6);
    } finally {
      registry.close();
    }
  }

  private static JpaSystemException wrapped(String state) {
    return new JpaSystemException(
        new IllegalStateException(
            new SQLException("fixture", state, new SocketException("fixture"))));
  }
}

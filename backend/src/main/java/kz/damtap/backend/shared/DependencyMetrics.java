package kz.damtap.backend.shared;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.stereotype.Component;

@Component
public final class DependencyMetrics {
  private final Counter identity;
  private final Counter database;

  DependencyMetrics(MeterRegistry registry) {
    identity = registry.counter("damtap.dependency.unavailable", "dependency", "oidc");
    database = registry.counter("damtap.dependency.unavailable", "dependency", "postgres");
  }

  public void identityUnavailable() {
    identity.increment();
  }

  public void databaseUnavailable() {
    database.increment();
  }
}

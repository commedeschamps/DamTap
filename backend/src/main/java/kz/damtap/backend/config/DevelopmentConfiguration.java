package kz.damtap.backend.config;

import org.springframework.context.annotation.*;
import org.springframework.core.env.Environment;

/**
 * Prevent an accidentally exported PostgreSQL URL from being modified by legacy dev Hibernate
 * update.
 */
@Configuration(proxyBeanMethods = false)
@Profile("dev")
final class DevelopmentConfiguration {
  DevelopmentConfiguration(Environment environment) {
    if (environment.matchesProfiles("postgres", "prod")
        || !environment.getRequiredProperty("spring.datasource.url").startsWith("jdbc:h2:"))
      throw new IllegalStateException(
          "The dev profile is H2-only; use postgres for Flyway-managed PostgreSQL");
  }
}

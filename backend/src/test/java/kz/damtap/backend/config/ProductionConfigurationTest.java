package kz.damtap.backend.config;

import static org.assertj.core.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class ProductionConfigurationTest {
  private MockEnvironment environment() {
    var env =
        new MockEnvironment()
            .withProperty("spring.datasource.url", "jdbc:postgresql://localhost/test")
            .withProperty("spring.datasource.username", "external-user")
            .withProperty("spring.datasource.password", "test-placeholder")
            .withProperty("app.customer-jwt-issuer", "https://issuer.example.invalid")
            .withProperty("app.customer-jwt-audience", "damtap")
            .withProperty("spring.jpa.hibernate.ddl-auto", "validate")
            .withProperty("spring.flyway.enabled", "true")
            .withProperty("app.seed-demo", "false");
    env.setActiveProfiles("prod", "postgres");
    return env;
  }

  @Test
  void completeConfigurationIsAccepted() {
    assertThatCode(() -> new ProductionConfiguration(environment())).doesNotThrowAnyException();
  }

  @Test
  void missingSecretsInsecureIssuerAndAutomaticSchemaChangesFailClosed() {
    for (String key :
        new String[] {
          "spring.datasource.password", "app.customer-jwt-issuer", "app.customer-jwt-audience"
        })
      assertThatThrownBy(() -> new ProductionConfiguration(environment().withProperty(key, "")))
          .isInstanceOf(IllegalStateException.class);
    assertThatThrownBy(
            () ->
                new ProductionConfiguration(
                    environment()
                        .withProperty("app.customer-jwt-issuer", "http://issuer.example.invalid")))
        .isInstanceOf(IllegalStateException.class);
    assertThatThrownBy(
            () ->
                new ProductionConfiguration(
                    environment().withProperty("spring.jpa.hibernate.ddl-auto", "update")))
        .isInstanceOf(IllegalStateException.class);
    assertThatThrownBy(
            () -> new ProductionConfiguration(environment().withProperty("app.seed-demo", "true")))
        .isInstanceOf(IllegalStateException.class);
    var mixed = environment();
    mixed.addActiveProfile("dev");
    assertThatThrownBy(() -> new ProductionConfiguration(mixed))
        .isInstanceOf(IllegalStateException.class);
  }

  @Test
  void stagingRequiresVerifiedTlsAndSeparateMigrationRole() {
    var settings =
        environment()
            .withProperty(
                "spring.datasource.url", "jdbc:postgresql://localhost/test?sslmode=verify-full")
            .withProperty("spring.flyway.url", "${spring.datasource.url}")
            .withProperty("spring.flyway.user", "migration-user")
            .withProperty("spring.flyway.password", "migration-placeholder");
    assertThatCode(() -> new StagingConfiguration(settings)).doesNotThrowAnyException();
    for (String query :
        new String[] {
          "sslmode=require",
          "sslmode=verify-full&sslmode=disable",
          "sslmode=verify-full&sslfactory=org.postgresql.ssl.NonValidatingFactory",
          "sslmode=verify-full&sslhostnameverifier=dev.FakeVerifier",
          "sslmode=verify-full&user=overridden"
        }) {
      settings.setProperty("spring.datasource.url", "jdbc:postgresql://localhost/test?" + query);
      assertThatThrownBy(() -> new StagingConfiguration(settings))
          .hasMessageContaining("sslmode=verify-full");
    }
    settings.setProperty(
        "spring.datasource.url", "jdbc:postgresql://localhost/test?sslmode=verify-full");
    settings.setProperty(
        "spring.flyway.user", settings.getRequiredProperty("spring.datasource.username"));
    assertThatThrownBy(() -> new StagingConfiguration(settings))
        .hasMessageContaining("separate Flyway");
  }

  @Test
  void developmentCannotAccidentallyUpdatePostgres() {
    var env = new MockEnvironment().withProperty("spring.datasource.url", "jdbc:h2:mem:test");
    env.setActiveProfiles("dev");
    assertThatCode(() -> new DevelopmentConfiguration(env)).doesNotThrowAnyException();
    env.setProperty("spring.datasource.url", "jdbc:postgresql://localhost/test");
    assertThatThrownBy(() -> new DevelopmentConfiguration(env))
        .isInstanceOf(IllegalStateException.class);
  }
}

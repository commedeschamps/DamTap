package kz.damtap.backend.config;

import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.Properties;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;

@Configuration(proxyBeanMethods = false)
@Profile("staging")
final class StagingConfiguration {
  StagingConfiguration(Environment environment) {
    String appUser = environment.getRequiredProperty("spring.datasource.username");
    String migrationUser = environment.getRequiredProperty("spring.flyway.user");
    if (migrationUser.isBlank()
        || appUser.equals(migrationUser)
        || environment.getRequiredProperty("spring.flyway.password").isBlank()) {
      throw new IllegalStateException("Staging requires a separate Flyway database role");
    }
    String url = environment.getRequiredProperty("spring.datasource.url");
    if (!url.equals(environment.getRequiredProperty("spring.flyway.url"))
        || !url.startsWith("jdbc:postgresql:")
        || !verifiesDatabaseHost(url)) {
      throw new IllegalStateException("Staging requires PostgreSQL with sslmode=verify-full");
    }
  }

  private static boolean verifiesDatabaseHost(String url) {
    try {
      var settings = DriverManager.getDriver(url).getPropertyInfo(url, new Properties());
      return Arrays.stream(settings)
              .anyMatch(
                  setting -> "sslmode".equals(setting.name) && "verify-full".equals(setting.value))
          && Arrays.stream(settings)
              .noneMatch(
                  setting ->
                      setting.value != null
                          && (("sslfactory".equals(setting.name)
                                  && !"org.postgresql.ssl.LibPQFactory".equals(setting.value))
                              || "sslhostnameverifier".equals(setting.name)
                              || "user".equals(setting.name)
                              || "password".equals(setting.name)));
    } catch (SQLException invalid) {
      // The parsed URL may contain credentials. Keep diagnostics independent of its value.
      return false;
    }
  }
}

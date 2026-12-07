package kz.damtap.backend;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.*;

@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
      "app.seed-demo=false", "app.admin-key=review-only-test-key",
      "app.public-write-limit-per-minute=1000", "app.global-write-limit-per-minute=1000"
    })
@ActiveProfiles("postgres")
class PostgresSecurityIT extends SecurityRegressionTest {
  @DynamicPropertySource
  static void database(DynamicPropertyRegistry registry) {
    PostgresTestDatabase.configure(registry);
  }
}

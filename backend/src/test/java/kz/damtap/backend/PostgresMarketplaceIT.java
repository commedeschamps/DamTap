package kz.damtap.backend;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest(
    classes = {DamTapApplication.class, PartnerMarketplaceTest.TimeConfiguration.class},
    properties = {
      "spring.jpa.hibernate.ddl-auto=validate",
      "app.seed-demo=false",
      "app.admin-key=marketplace-test-key",
      "app.admin-oidc-subjects=marketplace-admin",
      "app.public-write-limit-per-minute=1000",
      "app.admin-attempts-per-minute=1000",
      "app.global-write-limit-per-minute=1000"
    })
@ActiveProfiles("postgres")
class PostgresMarketplaceIT extends PartnerMarketplaceTest {
  @DynamicPropertySource
  static void postgres(DynamicPropertyRegistry registry) {
    PostgresTestDatabase.configure(registry);
  }
}

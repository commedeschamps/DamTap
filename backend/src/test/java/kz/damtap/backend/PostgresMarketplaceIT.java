package kz.damtap.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import kz.damtap.backend.reservation.PickupCodeCleanup;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.lang.Nullable;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest(
    classes = {DamTapApplication.class, PartnerMarketplaceTest.TimeConfiguration.class},
    properties = {
      "spring.jpa.hibernate.ddl-auto=validate",
      "app.pickup-code-cleanup.enabled=true",
      "app.pickup-code-cleanup.delay=PT1H",
      "app.seed-demo=false",
      "app.admin-key=marketplace-test-key",
      "app.admin-oidc-subjects=marketplace-admin",
      "app.public-write-limit-per-minute=1000",
      "app.admin-attempts-per-minute=1000",
      "app.global-write-limit-per-minute=1000"
    })
@ActiveProfiles("postgres")
class PostgresMarketplaceIT extends PartnerMarketplaceTest {
  @Autowired PickupCodeCleanup codeCleanup;
  @Autowired PlatformTransactionManager transactions;

  @Test
  void cleanupSkipsLockedRowsThenRetriesWithoutChangingReservationState() throws Exception {
    var restaurant = tenant("cleanup-owner");
    String offer = draft(restaurant, "cleanup-owner");
    UUID locked = UUID.fromString(publishAndBook(restaurant, offer, "cleanup-owner", "cleanup-a"));
    UUID available =
        UUID.fromString(
            json(book(offer, "cleanup-b").andExpect(status().isCreated())).path("id").asText());

    clock.current = START;
    issue(locked.toString(), "cleanup-a").andExpect(status().isOk());
    issue(available.toString(), "cleanup-b").andExpect(status().isOk());
    codeCleanup.runBatch();
    assertThat(digest(locked)).isNotNull();
    assertThat(digest(available)).isNotNull();

    clock.current = END;
    var worker = Executors.newSingleThreadExecutor();
    try {
      new TransactionTemplate(transactions)
          .executeWithoutResult(
              transaction -> {
                jdbc.queryForObject(
                    "select id from reservations where id = ? for update", UUID.class, locked);
                try {
                  worker.submit(codeCleanup::runBatch).get(5, TimeUnit.SECONDS);
                } catch (Exception failure) {
                  throw new IllegalStateException(failure);
                }
                assertThat(digest(locked)).isNotNull();
                assertThat(digest(available)).isNull();
              });
    } finally {
      worker.shutdownNow();
    }

    codeCleanup.runBatch();
    codeCleanup.runBatch();
    assertThat(digest(locked)).isNull();
    assertThat(
            jdbc.queryForObject(
                "select status from reservations where id = ?", String.class, locked))
        .isEqualTo("ACTIVE");
    mvc.perform(get("/api/reservations/" + locked).with(jwt().jwt(t -> t.subject("cleanup-a"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("EXPIRED"))
        .andExpect(jsonPath("$.unitPrice").value(700))
        .andExpect(jsonPath("$.quantityLeft").value(1));
  }

  @Nullable
  private String digest(UUID id) {
    return jdbc.queryForObject(
        "select pickup_code_hash from reservations where id = ?", String.class, id);
  }

  @DynamicPropertySource
  static void postgres(DynamicPropertyRegistry registry) {
    PostgresTestDatabase.configure(registry);
  }
}

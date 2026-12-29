package kz.damtap.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.Map;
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
      "app.pricing.strategy=dynamic",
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
  void suspensionHidesDynamicPriceQuotesAndRestorationUsesCurrentPricing() throws Exception {
    String owner = "dynamic-suspension-owner";
    String buyer = "dynamic-suspension-buyer";
    var restaurant = tenant(owner);
    String offer = draft(restaurant, owner);
    String existing = publishAndBook(restaurant, offer, owner, buyer);
    String pricing =
        "/api/partner/restaurants/" + restaurant.id() + "/offers/" + offer + "/pricing";
    send(
            post(pricing),
            owner,
            Map.of(
                "price",
                700,
                "minimumPrice",
                600,
                "pricingMode",
                "DYNAMIC",
                "reason",
                "Window pricing"))
        .andExpect(status().isOk());
    clock.current = END.minusSeconds(15 * 60);
    String detail = "/api/offers/" + offer;
    var before = json(mvc.perform(get(detail)).andExpect(status().isOk()));
    int quote = before.path("price").intValue();
    assertThat(quote).isBetween(600, 699);
    assertThat(before.path("quantityLeft").intValue()).isEqualTo(2);

    String path = "/api/administration/restaurants/" + restaurant.id();
    String admin = "marketplace-admin";
    send(post(path + "/suspend"), admin, Map.of("reason", "Pause dynamic offer"))
        .andExpect(status().isNoContent());
    mvc.perform(
            get("/api/v2/offers").param("ids", offer).param("maxPrice", Integer.toString(quote)))
        .andExpect(jsonPath("$.items").isEmpty());
    mvc.perform(get(detail)).andExpect(status().isNotFound());
    book(offer, "dynamic-suspension-new-buyer")
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.detail").value("Заведение временно недоступно."));

    send(post(path + "/restore"), admin, null).andExpect(status().isNoContent());
    mvc.perform(get(detail))
        .andExpect(jsonPath("$.price").value(quote))
        .andExpect(jsonPath("$.quantityLeft").value(2));
    mvc.perform(
            get("/api/v2/offers").param("ids", offer).param("maxPrice", Integer.toString(quote)))
        .andExpect(jsonPath("$.items[0].id").value(offer))
        .andExpect(jsonPath("$.items[0].price").value(quote));
    send(get("/api/reservations/" + existing), buyer, null)
        .andExpect(jsonPath("$.unitPrice").value(700));
  }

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

package kz.damtap.backend;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import kz.damtap.backend.offer.OfferPriceHistoryRepository;
import kz.damtap.backend.offer.OfferRepository;
import kz.damtap.backend.reservation.ReservationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(
    properties = {
      "spring.datasource.url=jdbc:h2:mem:damtap-dynamic-pricing-tests;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000",
      "spring.jpa.hibernate.ddl-auto=create-drop",
      "app.seed-demo=false",
      "app.admin-key=dynamic-pricing-test-key",
      "app.pricing.strategy=dynamic"
    })
@AutoConfigureMockMvc
class DynamicPricingIntegrationTest {
  private static final String KEY = "dynamic-pricing-test-key";
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper mapper;
  @Autowired OfferRepository offers;
  @Autowired OfferPriceHistoryRepository priceHistory;
  @Autowired ReservationRepository reservations;

  @BeforeEach
  void reset() {
    reservations.deleteAll();
    priceHistory.deleteAll();
    offers.deleteAll();
  }

  @Test
  void homeBoundsTheUnionAndRanksEffectiveDiscountsBeforeLimiting() throws Exception {
    Instant now = Instant.now();
    Instant start = now.minusSeconds(60);
    Instant end = now.plusSeconds(3600);
    for (int i = 0; i < 16; i++) {
      createOffer(900, 2000, 900, 4, start, end);
    }
    String sooner = createOffer(900, 2000, 900, 4, start, end.minusSeconds(30));
    String best = createOffer(1000, 2000, 500, 4, now.minusSeconds(11400), now.plusSeconds(3000));
    mvc.perform(get("/api/v2/offers").param("view", "home"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.size").value(15))
        .andExpect(jsonPath("$.items.length()").value(10))
        .andExpect(jsonPath("$.items[8].id").value(best))
        .andExpect(jsonPath("$.items[8].price").value(600))
        .andExpect(jsonPath("$.items[9].id").value(sooner))
        .andExpect(jsonPath("$.categoryCounts.ready").value(18))
        .andExpect(jsonPath("$.totalElements").value(18));
  }

  @Test
  void currentPricesDriveDiscountOrderBudgetFacetsAndBounds() throws Exception {
    Instant now = Instant.now();
    createOffer(900, 2000, 900, 4, now.minusSeconds(60), now.plusSeconds(3000));
    String best = createOffer(1000, 2000, 500, 4, now.minusSeconds(11400), now.plusSeconds(3000));
    mvc.perform(get("/api/v2/offers").param("sort", "discount").param("size", "1"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].id").value(best))
        .andExpect(jsonPath("$.priceBounds.min").value(600));
    mvc.perform(get("/api/v2/offers").param("maxPrice", "700"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(1))
        .andExpect(jsonPath("$.categoryCounts.ready").value(1))
        .andExpect(jsonPath("$.items[0].price").value(600));
  }

  @Test
  void dynamicStrategyMarkdownsPriceAndPreservesReservationSnapshot() throws Exception {
    Instant now = Instant.now();
    String offerId =
        createOffer(1000, 2000, 500, 4, now.minusSeconds(11_400), now.plusSeconds(3_000));

    mvc.perform(get("/api/offers"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].price").value(600));
    mvc.perform(get("/api/v2/offers"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].price").value(600));
    mvc.perform(
            get("/api/v2/offers")
                .param("category", "ready")
                .param("district", "Есиль")
                .param("maxPrice", "1000")
                .param("soon", "true")
                .param("ids", offerId)
                .param("size", "1"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].id").value(offerId))
        .andExpect(jsonPath("$.items[0].price").value(600))
        .andExpect(jsonPath("$.totalElements").value(1))
        .andExpect(jsonPath("$.categoryCounts.ready").value(1))
        .andExpect(jsonPath("$.districts[0]").value("Есиль"));
    mvc.perform(get("/api/offers/" + offerId))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.price").value(600));

    String firstJson =
        mvc.perform(
                post("/api/reservations")
                    .with(jwt().jwt(j -> j.subject("customer-1")))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"offerId\":\"" + offerId + "\",\"quantity\":2}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.unitPrice").value(600))
            .andExpect(jsonPath("$.totalPrice").value(1200))
            .andExpect(jsonPath("$.quantityLeft").value(2))
            .andReturn()
            .getResponse()
            .getContentAsString();
    String firstId = mapper.readTree(firstJson).get("id").asText();

    mvc.perform(get("/api/offers/" + offerId))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.price").value(700));

    mvc.perform(
            post("/api/reservations")
                .with(jwt().jwt(j -> j.subject("customer-2")))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"offerId\":\"" + offerId + "\",\"quantity\":1}"))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.unitPrice").value(700))
        .andExpect(jsonPath("$.totalPrice").value(700))
        .andExpect(jsonPath("$.quantityLeft").value(1));

    mvc.perform(get("/api/reservations/" + firstId).with(jwt().jwt(j -> j.subject("customer-1"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.unitPrice").value(600))
        .andExpect(jsonPath("$.totalPrice").value(1200));
  }

  @Test
  void adminPricingUpdateLocksOfferRecordsHistoryAndPreservesSnapshots() throws Exception {
    Instant now = Instant.now();
    String offerId =
        createOffer(1000, 2000, 500, 4, now.minusSeconds(11_400), now.plusSeconds(3_000));

    String reservationJson =
        mvc.perform(
                post("/api/reservations")
                    .with(jwt().jwt(j -> j.subject("customer-1")))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"offerId\":\"" + offerId + "\",\"quantity\":1}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.unitPrice").value(600))
            .andReturn()
            .getResponse()
            .getContentAsString();
    String reservationId = mapper.readTree(reservationJson).get("id").asText();

    mvc.perform(
            post("/api/admin/offers/" + offerId + "/pricing")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"price\":900,\"minimumPrice\":400,\"reason\":\"Late evening floor\"}"))
        .andExpect(status().isUnauthorized());

    mvc.perform(
            post("/api/admin/offers/" + offerId + "/pricing")
                .header("X-Admin-Key", KEY)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"price\":2500,\"minimumPrice\":400,\"reason\":\"Too high\"}"))
        .andExpect(status().isBadRequest());

    mvc.perform(
            post("/api/admin/offers/" + offerId + "/pricing")
                .header("X-Admin-Key", KEY)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"price\":900,\"minimumPrice\":950,\"reason\":\"Invalid floor\"}"))
        .andExpect(status().isBadRequest());

    mvc.perform(
            post("/api/admin/offers/" + offerId + "/pricing")
                .header("X-Admin-Key", KEY)
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    "{\"price\":900,\"minimumPrice\":400,\"reason\":\"Late evening markdown floor\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.price").value(550));

    mvc.perform(get("/api/admin/offers/" + offerId + "/price-history").header("X-Admin-Key", KEY))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].offerId").value(offerId))
        .andExpect(jsonPath("$[0].previousPrice").value(1000))
        .andExpect(jsonPath("$[0].newPrice").value(900))
        .andExpect(jsonPath("$[0].previousMinimumPrice").value(500))
        .andExpect(jsonPath("$[0].newMinimumPrice").value(400))
        .andExpect(jsonPath("$[0].strategy").value("dynamic-markdown-v1"))
        .andExpect(jsonPath("$[0].reason").value("Late evening markdown floor"));

    mvc.perform(
            get("/api/reservations/" + reservationId).with(jwt().jwt(j -> j.subject("customer-1"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.unitPrice").value(600));

    mvc.perform(
            post("/api/admin/offers/missing-id/pricing")
                .header("X-Admin-Key", KEY)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"price\":900,\"reason\":\"Missing\"}"))
        .andExpect(status().isNotFound());
    mvc.perform(get("/api/admin/offers/missing-id/price-history").header("X-Admin-Key", KEY))
        .andExpect(status().isNotFound());
  }

  @Test
  void validatesMinimumPriceAndDefaultsWhenOmitted() throws Exception {
    Instant now = Instant.now();
    mvc.perform(
            post("/api/admin/offers")
                .header("X-Admin-Key", KEY)
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    offerPayload(
                        1000, 2000, 1100, 4, now.minusSeconds(11_400), now.plusSeconds(3_000))))
        .andExpect(status().isBadRequest());

    String offerId =
        createOffer(1000, 2000, null, 2, now.minusSeconds(11_400), now.plusSeconds(3_000));
    mvc.perform(
            post("/api/reservations")
                .with(jwt().jwt(j -> j.subject("customer-3")))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"offerId\":\"" + offerId + "\",\"quantity\":1}"))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.unitPrice").value(1000))
        .andExpect(jsonPath("$.totalPrice").value(1000));
  }

  private String createOffer(
      int price,
      int oldPrice,
      Integer minimumPrice,
      int quantity,
      Instant pickupStartsAt,
      Instant endsAt)
      throws Exception {
    String body =
        mvc.perform(
                post("/api/admin/offers")
                    .header("X-Admin-Key", KEY)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        offerPayload(
                            price, oldPrice, minimumPrice, quantity, pickupStartsAt, endsAt)))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return mapper.readTree(body).get("id").asText();
  }

  private String offerPayload(
      int price,
      int oldPrice,
      Integer minimumPrice,
      int quantity,
      Instant pickupStartsAt,
      Instant endsAt)
      throws Exception {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("title", "Динамический сет");
    payload.put("venue", "Тест Кафе");
    payload.put("category", "ready");
    payload.put("district", "Есиль");
    payload.put("address", "Достык 10");
    payload.put("image", "/images/food/beef-samsa.webp");
    payload.put("distanceKm", 1.2);
    payload.put("price", price);
    payload.put("oldPrice", oldPrice);
    payload.put("endsAt", endsAt.toString());
    payload.put("pickupStartsAt", pickupStartsAt.toString());
    payload.put("pickupInstructions", "На кассе");
    payload.put("quantityLeft", quantity);
    payload.put("allergens", List.of("Глютен"));
    if (minimumPrice != null) {
      payload.put("minimumPrice", minimumPrice);
    }
    return mapper.writeValueAsString(payload);
  }
}

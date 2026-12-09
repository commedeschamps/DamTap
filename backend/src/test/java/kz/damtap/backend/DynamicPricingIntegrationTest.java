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
  @Autowired ReservationRepository reservations;

  @BeforeEach
  void reset() {
    reservations.deleteAll();
    offers.deleteAll();
  }

  @Test
  void dynamicStrategyMarkdownsPriceAndPreservesReservationSnapshot() throws Exception {
    Instant now = Instant.now();
    String offerId =
        createOffer(1000, 2000, 500, 4, now.minusSeconds(11_400), now.plusSeconds(3_000));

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

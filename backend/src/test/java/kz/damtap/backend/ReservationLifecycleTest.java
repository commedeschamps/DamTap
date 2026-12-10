package kz.damtap.backend;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import kz.damtap.backend.offer.OfferRepository;
import kz.damtap.backend.reservation.ReservationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(
    properties = {
      "spring.datasource.url=jdbc:h2:mem:damtap-reservation-lifecycle;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000",
      "spring.jpa.hibernate.ddl-auto=create-drop",
      "app.seed-demo=false",
      "app.admin-key=lifecycle-test-key"
    })
@AutoConfigureMockMvc
class ReservationLifecycleTest {
  private static final String KEY = "lifecycle-test-key";
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper mapper;
  @Autowired OfferRepository offers;
  @Autowired ReservationRepository reservations;
  @Autowired JdbcTemplate jdbc;

  @BeforeEach
  void reset() {
    reservations.deleteAll();
    offers.deleteAll();
  }

  @Test
  void customerListsAndCancelsOwnReservationRestoringStockAndQuota() throws Exception {
    String offerId = createOffer(3);

    String firstJson =
        mvc.perform(
                post("/api/reservations")
                    .with(jwt().jwt(j -> j.subject("customer-1")))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"offerId\":\"" + offerId + "\",\"quantity\":3}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.status").value("ACTIVE"))
            .andExpect(jsonPath("$.cancelledAt").doesNotExist())
            .andExpect(jsonPath("$.pickedUpAt").doesNotExist())
            .andExpect(jsonPath("$.quantityLeft").value(0))
            .andReturn()
            .getResponse()
            .getContentAsString();
    String reservationId = mapper.readTree(firstJson).get("id").asText();

    mvc.perform(get("/api/reservations").with(jwt().jwt(j -> j.subject("customer-1"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(1)))
        .andExpect(jsonPath("$[0].id").value(reservationId))
        .andExpect(jsonPath("$[0].status").value("ACTIVE"));

    mvc.perform(get("/api/reservations").with(jwt().jwt(j -> j.subject("customer-2"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(0)));

    mvc.perform(
            post("/api/reservations/" + reservationId + "/cancel")
                .with(jwt().jwt(j -> j.subject("customer-2"))))
        .andExpect(status().isNotFound());

    mvc.perform(
            post("/api/reservations/" + reservationId + "/cancel")
                .with(jwt().jwt(j -> j.subject("customer-1"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("CANCELLED"))
        .andExpect(jsonPath("$.cancelledAt").isString())
        .andExpect(jsonPath("$.pickedUpAt").doesNotExist())
        .andExpect(jsonPath("$.quantityLeft").value(3));

    mvc.perform(
            post("/api/reservations/" + reservationId + "/cancel")
                .with(jwt().jwt(j -> j.subject("customer-1"))))
        .andExpect(status().isConflict());

    mvc.perform(
            post("/api/reservations")
                .with(jwt().jwt(j -> j.subject("customer-1")))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"offerId\":\"" + offerId + "\",\"quantity\":2}"))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.status").value("ACTIVE"))
        .andExpect(jsonPath("$.quantityLeft").value(1));
  }

  @Test
  void adminMarksReservationPickedUpAndPreventsCancellation() throws Exception {
    String offerId = createOffer(3);
    String body =
        mvc.perform(
                post("/api/reservations")
                    .with(jwt().jwt(j -> j.subject("customer-1")))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"offerId\":\"" + offerId + "\",\"quantity\":1}"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    String reservationId = mapper.readTree(body).get("id").asText();

    mvc.perform(post("/api/admin/reservations/" + reservationId + "/pickup"))
        .andExpect(status().isUnauthorized());
    mvc.perform(
            post("/api/admin/reservations/" + UUID.randomUUID() + "/pickup")
                .header("X-Admin-Key", KEY))
        .andExpect(status().isNotFound());

    mvc.perform(
            post("/api/admin/reservations/" + reservationId + "/pickup").header("X-Admin-Key", KEY))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("PICKED_UP"))
        .andExpect(jsonPath("$.pickedUpAt").isString())
        .andExpect(jsonPath("$.cancelledAt").doesNotExist())
        .andExpect(jsonPath("$.quantityLeft").value(2));

    mvc.perform(
            post("/api/admin/reservations/" + reservationId + "/pickup").header("X-Admin-Key", KEY))
        .andExpect(status().isConflict());

    mvc.perform(
            post("/api/reservations/" + reservationId + "/cancel")
                .with(jwt().jwt(j -> j.subject("customer-1"))))
        .andExpect(status().isConflict());

    mvc.perform(get("/api/offers/" + offerId))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.quantityLeft").value(2));
  }

  @Test
  void cannotCancelReservationAfterOfferExpires() throws Exception {
    String offerId = createOffer(3);
    String body =
        mvc.perform(
                post("/api/reservations")
                    .with(jwt().jwt(j -> j.subject("customer-1")))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"offerId\":\"" + offerId + "\",\"quantity\":1}"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    String reservationId = mapper.readTree(body).get("id").asText();

    jdbc.update(
        "update offers set ends_at = ? where id = ?",
        Timestamp.from(Instant.now().minusSeconds(60)),
        offerId);

    mvc.perform(
            post("/api/reservations/" + reservationId + "/cancel")
                .with(jwt().jwt(j -> j.subject("customer-1"))))
        .andExpect(status().isConflict());

    mvc.perform(get("/api/offers/" + offerId))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.quantityLeft").value(2));
  }

  private String createOffer(int quantity) throws Exception {
    Instant now = Instant.now();
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("title", "Сет дня");
    payload.put("venue", "Бистро");
    payload.put("category", "ready");
    payload.put("district", "Есиль");
    payload.put("address", "Достык 12");
    payload.put("image", "/images/food/beef-samsa.webp");
    payload.put("distanceKm", 1.1);
    payload.put("price", 800);
    payload.put("oldPrice", 1600);
    payload.put("endsAt", now.plusSeconds(3600).toString());
    payload.put("pickupStartsAt", now.minusSeconds(600).toString());
    payload.put("pickupInstructions", "На стойке");
    payload.put("quantityLeft", quantity);
    payload.put("allergens", List.of("Глютен"));
    String body =
        mvc.perform(
                post("/api/admin/offers")
                    .header("X-Admin-Key", KEY)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(mapper.writeValueAsString(payload)))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return mapper.readTree(body).get("id").asText();
  }
}

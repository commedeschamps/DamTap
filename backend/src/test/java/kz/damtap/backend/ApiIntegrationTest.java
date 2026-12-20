package kz.damtap.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import kz.damtap.backend.offer.*;
import kz.damtap.backend.partner.*;
import kz.damtap.backend.reservation.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.lang.Nullable;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@SpringBootTest(
    properties = {
      "spring.datasource.url=jdbc:h2:mem:damtap-tests;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000",
      "spring.jpa.hibernate.ddl-auto=create-drop",
      "app.seed-demo=false",
      "spring.jpa.properties.hibernate.generate_statistics=true",
      "app.admin-key=local-integration-test-key"
    })
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.cors.allowed-origins=https://frontend.example.invalid")
class ApiIntegrationTest {
  private static final String KEY = "local-integration-test-key";
  private static final AtomicInteger CLIENTS = new AtomicInteger();

  private String clientAddress;
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper mapper;
  @Autowired OfferRepository offers;
  @Autowired OfferPriceHistoryRepository priceHistory;
  @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
  @Autowired ReservationRepository reservations;
  @Autowired PartnerApplicationRepository partners;

  @BeforeEach
  void reset() {
    clientAddress = "2001:db8::" + Integer.toHexString(CLIENTS.incrementAndGet());
    reservations.deleteAll();
    priceHistory.deleteAll();
    partners.deleteAll();
    offers.deleteAll();
  }

  @Test
  void catalogMatchesFrontendAndFiltersSearchCategoryAndPrice() throws Exception {
    String first = createOffer("Круассан", "bakery", 750, 3);
    createOffer("Боул", "ready", 1200, 4);
    mvc.perform(get("/api/offers").param("q", "ДОСТЫК").param("category", "bakery"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(1)))
        .andExpect(jsonPath("$[0].id").value(first))
        .andExpect(jsonPath("$[0].price").value(750))
        .andExpect(jsonPath("$[0].quantityLeft").value(3))
        .andExpect(jsonPath("$[0].pickupStartsAt").isString())
        .andExpect(jsonPath("$[0].endsAt").isString())
        .andExpect(jsonPath("$[0].allergens[0]").value("Глютен"));
    mvc.perform(get("/api/offers").param("sort", "price"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].price").value(750));
    mvc.perform(get("/api/offers/" + first))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.id").value(first));
  }

  @Test
  void discountOrdersByFractionBeforePagination() throws Exception {
    String half = createOffer("Хлеб", "bakery", 500, 3);
    String best = createOffer("Кекс", "bakery", 750, 3);
    jdbc.update("update offers set old_price = ? where id = ?", 1900, best);
    for (int page = 0; page < 2; page++) {
      mvc.perform(
              get("/api/v2/offers")
                  .param("sort", "discount")
                  .param("category", "bakery")
                  .param("size", "1")
                  .param("page", String.valueOf(page)))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.items[0].id").value(page == 0 ? best : half));
    }
  }

  @Test
  void soldOutAndExpiredOffersAreExcludedFromCatalog() throws Exception {
    createOffer("Sold out", "bakery", 750, 0);
    String expiredId = createOffer("Expired", "bakery", 750, 3);
    jdbc.update(
        "update offers set ends_at = ?, pickup_starts_at = ? where id = ?",
        java.sql.Timestamp.from(Instant.now().minusSeconds(60)),
        java.sql.Timestamp.from(Instant.now().minusSeconds(3600)),
        expiredId);
    mvc.perform(get("/api/offers")).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
    mvc.perform(
            post("/api/reservations")
                .with(jwt())
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("offerId", expiredId, "quantity", 1))))
        .andExpect(status().isConflict());
    assertThat(reservations.count()).isZero();
  }

  @Test
  void reservationUsesServerPriceAndPersistsRemainingStock() throws Exception {
    String offerId = createOffer("Круассан", "bakery", 750, 3);
    String body =
        mvc.perform(
                post("/api/reservations")
                    .with(jwt())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(mapper.writeValueAsString(Map.of("offerId", offerId, "quantity", 2))))
            .andExpect(status().isCreated())
            .andExpect(header().exists("Location"))
            .andExpect(jsonPath("$.totalPrice").value(1500))
            .andExpect(jsonPath("$.quantityLeft").value(1))
            .andReturn()
            .getResponse()
            .getContentAsString();
    String id = mapper.readTree(body).get("id").asText();
    mvc.perform(get("/api/reservations/" + id).with(jwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.quantity").value(2))
        .andExpect(jsonPath("$.unitPrice").value(750));
    assertThat(offers.findById(offerId).orElseThrow().quantityLeft()).isEqualTo(1);
    assertThat(reservations.count()).isEqualTo(1);
  }

  @Test
  void keyedReservationReplaysTheSameReceiptAndRejectsChangedInput() throws Exception {
    String offer = createOffer("Бронь с ключом", "bakery", 750, 3);
    String first =
        reserve(offer, 2, 750, "receipt-one", "buyer")
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getHeader("Location");
    if (first == null) throw new AssertionError("Created reservation has no Location header");

    jdbc.update("update offers set price = ?, minimum_price = ? where id = ?", 500, 500, offer);
    reserve(offer, 2, 750, "receipt-one", "buyer")
        .andExpect(status().isCreated())
        .andExpect(header().string("Location", first))
        .andExpect(jsonPath("$.unitPrice").value(750));
    reserve(offer, 1, 750, "receipt-one", "buyer")
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
    reserve(offer, 2, null, "receipt-one", "buyer")
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.type").value("urn:damtap:problem:idempotency-key-reused"));
    String otherOffer = createOffer("Другое предложение", "bakery", 750, 3);
    reserve(otherOffer, 2, 750, "receipt-one", "buyer").andExpect(status().isConflict());
    reserve(otherOffer, 1, null, "receipt-one", "other-buyer").andExpect(status().isCreated());
    assertThat(reservations.count()).isEqualTo(2);
    assertThat(offers.findById(offer).orElseThrow().quantityLeft()).isEqualTo(1);
    assertThat(offers.findById(otherOffer).orElseThrow().quantityLeft()).isEqualTo(2);

    mvc.perform(post(first + "/cancel").with(jwt().jwt(token -> token.subject("buyer"))))
        .andExpect(status().isOk());
    reserve(offer, 2, 750, "receipt-one", "buyer")
        .andExpect(status().isCreated())
        .andExpect(header().string("Location", first))
        .andExpect(jsonPath("$.status").value("CANCELLED"));
    assertThat(offers.findById(offer).orElseThrow().quantityLeft()).isEqualTo(3);
  }

  @Test
  void stalePriceLeavesInventoryAndKeyAvailableForConfirmation() throws Exception {
    String offer = createOffer("Цена при подтверждении", "bakery", 750, 3);
    reserve(offer, 1, 700, "price-confirmation", "buyer")
        .andExpect(status().isConflict())
        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
        .andExpect(jsonPath("$.type").value("urn:damtap:problem:price-changed"))
        .andExpect(jsonPath("$.code").value("PRICE_CHANGED"))
        .andExpect(jsonPath("$.currentUnitPrice").value(750));
    assertThat(reservations.count()).isZero();
    assertThat(offers.findById(offer).orElseThrow().quantityLeft()).isEqualTo(3);
    reserve(offer, 1, 750, "price-confirmation", "buyer")
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.unitPrice").value(750));
  }

  @Test
  void invalidReservationKeyOrFractionalPriceIsRejectedBeforeWriting() throws Exception {
    String offer = createOffer("Валидация брони", "bakery", 750, 3);
    reserve(offer, 1, 750, "a".repeat(65), "buyer").andExpect(status().isBadRequest());
    reserve(offer, 1, 750, "one,two", "buyer").andExpect(status().isBadRequest());
    reserve(offer, 1, 750.5, "fractional", "buyer").andExpect(status().isBadRequest());
    assertThat(reservations.count()).isZero();
    assertThat(offers.findById(offer).orElseThrow().quantityLeft()).isEqualTo(3);
  }

  @Test
  void reservationHistoryPagesAreBoundedAndOnlyCountTheOwnersRows() throws Exception {
    String offer = createOffer("История броней", "bakery", 750, 3);
    String first = createdReservationId(offer, "history-first");
    String second = createdReservationId(offer, "history-second");
    jdbc.update(
        "update reservations set created_at = ? where id = ?",
        java.sql.Timestamp.from(Instant.now().minusSeconds(30)),
        java.util.UUID.fromString(first));
    reserve(offer, 1, null, "history-first", "someone-else").andExpect(status().isCreated());
    var owner = jwt().jwt(token -> token.subject("history-owner"));
    mvc.perform(get("/api/v2/reservations")).andExpect(status().isServiceUnavailable());
    mvc.perform(get("/api/v2/reservations").with(owner).param("size", "101"))
        .andExpect(status().isBadRequest());
    mvc.perform(get("/api/v2/reservations").with(owner).param("page", "100001"))
        .andExpect(status().isBadRequest());
    for (int page = 0; page < 3; page++) {
      var result =
          mvc.perform(
                  get("/api/v2/reservations")
                      .with(owner)
                      .param("page", String.valueOf(page))
                      .param("size", "1"))
              .andExpect(status().isOk())
              .andExpect(header().string("Cache-Control", "no-store"))
              .andExpect(jsonPath("$.page").value(page))
              .andExpect(jsonPath("$.size").value(1))
              .andExpect(jsonPath("$.totalElements").value(2))
              .andExpect(jsonPath("$.items", hasSize(page < 2 ? 1 : 0)));
      if (page < 2) {
        result.andExpect(jsonPath("$.items[0].id").value(page == 0 ? second : first));
      }
    }
    mvc.perform(get("/api/reservations").with(owner))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(2)));
  }

  @Test
  void insufficientStockDoesNotCreateReservationOrDecrementStock() throws Exception {
    String offerId = createOffer("Круассан", "bakery", 750, 1);
    mvc.perform(
            post("/api/reservations")
                .with(jwt())
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("offerId", offerId, "quantity", 2))))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.detail").isString());
    assertThat(offers.findById(offerId).orElseThrow().quantityLeft()).isEqualTo(1);
    assertThat(reservations.count()).isZero();
  }

  @Test
  void lastPortionCanOnlyBeReservedOnceAcrossConcurrentRequests() throws Exception {
    String offerId = createOffer("Последняя порция", "ready", 1000, 1);
    String json = mapper.writeValueAsString(Map.of("offerId", offerId, "quantity", 1));
    CountDownLatch start = new CountDownLatch(1);
    ExecutorService executor = Executors.newFixedThreadPool(2);
    try {
      java.util.concurrent.Callable<Integer> attempt =
          () -> {
            assertThat(start.await(5, TimeUnit.SECONDS)).isTrue();
            return mvc.perform(
                    post("/api/reservations")
                        .with(jwt())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andReturn()
                .getResponse()
                .getStatus();
          };
      Future<Integer> first = executor.submit(attempt);
      Future<Integer> second = executor.submit(attempt);
      start.countDown();
      assertThat(List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
          .containsExactlyInAnyOrder(201, 409);
    } finally {
      executor.shutdownNow();
    }
    assertThat(offers.findById(offerId).orElseThrow().quantityLeft()).isZero();
    assertThat(reservations.count()).isEqualTo(1);
  }

  @Test
  void partnerContactsPersistAndOnlyAdminCanReadThem() throws Exception {
    mvc.perform(
            post("/api/partner-applications")
                .with(
                    jwt()
                        .jwt(
                            j ->
                                j.claim("email", "owner@example.kz").claim("email_verified", true)))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"venue\":\"Новая пекарня\",\"email\":\"owner@example.kz\"}"))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.id").isString())
        .andExpect(jsonPath("$.email").doesNotExist());
    mvc.perform(get("/api/admin/partner-applications")).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/admin/partner-applications").header("X-Admin-Key", "wrong"))
        .andExpect(status().isUnauthorized());
    mvc.perform(get("/api/admin/partner-applications").header("X-Admin-Key", KEY))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].email").value("owner@example.kz"));
    assertThat(partners.count()).isEqualTo(1);
  }

  @Test
  void invalidInputUnknownFieldsAndMissingResourcesReturnClientErrors() throws Exception {
    mvc.perform(
            post("/api/reservations")
                .with(jwt())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"offerId\":\"1\",\"quantity\":0}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.quantity").exists());
    mvc.perform(
            post("/api/reservations")
                .with(jwt())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"offerId\":\"1\",\"quantity\":1,\"price\":1}"))
        .andExpect(status().isBadRequest());
    mvc.perform(
            post("/api/partner-applications")
                .with(
                    jwt()
                        .jwt(
                            j ->
                                j.claim("email", "owner@example.kz").claim("email_verified", true)))
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("venue", " ", "email", "invalid"))))
        .andExpect(status().isBadRequest());
    mvc.perform(get("/api/offers/missing")).andExpect(status().isNotFound());
    mvc.perform(get("/api/reservations/not-a-uuid").with(jwt())).andExpect(status().isBadRequest());
    mvc.perform(get("/api/offers").param("category", "unknown")).andExpect(status().isBadRequest());
    mvc.perform(get("/api/offers").param("sort", "unknown")).andExpect(status().isBadRequest());
    mvc.perform(get("/api/offers").param("q", "a".repeat(201))).andExpect(status().isBadRequest());
  }

  @Test
  void offerCreationRequiresAdminKeyAndConsistentPriceAndDates() throws Exception {
    var input = offerInput("Тест", "ready", 1000, 1);
    mvc.perform(
            post("/api/admin/offers")
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(input)))
        .andExpect(status().isUnauthorized());
    var invalidPrice = mapper.valueToTree(input);
    ((com.fasterxml.jackson.databind.node.ObjectNode) invalidPrice).put("oldPrice", 1);
    mvc.perform(
            post("/api/admin/offers")
                .header("X-Admin-Key", KEY)
                .contentType(MediaType.APPLICATION_JSON)
                .content(invalidPrice.toString()))
        .andExpect(status().isBadRequest());
    var invalidDates = mapper.valueToTree(input);
    ((com.fasterxml.jackson.databind.node.ObjectNode) invalidDates)
        .put("endsAt", Instant.now().minusSeconds(1).toString());
    mvc.perform(
            post("/api/admin/offers")
                .header("X-Admin-Key", KEY)
                .contentType(MediaType.APPLICATION_JSON)
                .content(invalidDates.toString()))
        .andExpect(status().isBadRequest());
    assertThat(offers.count()).isZero();
  }

  @Test
  void dessertFilterPreservesBakeryCounts() throws Exception {
    createOffer("Классический чизкейк", "bakery", 750, 2);
    createOffer("Торт", "bakery", 900, 2);
    createOffer("Хлеб", "bakery", 500, 1);
    mvc.perform(get("/api/v2/offers").param("category", "desserts"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items", hasSize(2)))
        .andExpect(jsonPath("$.categoryCounts.desserts").value(2))
        .andExpect(jsonPath("$.categoryCounts.bakery").value(3));
  }

  @Test
  void pagedCataloguePreservesArrayContractAndUsesSqlPagination() throws Exception {
    createOffer("Первый", "ready", 1100, 2);
    createOffer("Второй", "bakery", 700, 2);
    createOffer("Третий", "bakery", 900, 2);
    mvc.perform(get("/api/v2/offers").param("sort", "price").param("page", "1").param("size", "1"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items", hasSize(1)))
        .andExpect(jsonPath("$.items[0].price").value(900))
        .andExpect(jsonPath("$.totalElements").value(3))
        .andExpect(jsonPath("$.page").value(1));
    mvc.perform(get("/api/offers")).andExpect(jsonPath("$", hasSize(3)));
    mvc.perform(get("/api/v2/offers").param("size", "101"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    mvc.perform(get("/api/v2/offers").param("page", "-1")).andExpect(status().isBadRequest());
  }

  @Test
  void frontendFiltersAndFacetsPrecedePagingAndArchiveResolvesUnavailableIds() throws Exception {
    String cheap = createOffer("Дешевый хлеб", "bakery", 500, 2);
    String ready = createOffer("Суп", "ready", 600, 3);
    String sold = createOffer("Распродан", "bakery", 450, 0);
    jdbc.update("update offers set district = ? where id = ?", "Другой район", ready);
    mvc.perform(get("/api/v2/offers").param("maxPrice", "550").param("size", "1"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(1))
        .andExpect(jsonPath("$.items[0].id").value(cheap))
        .andExpect(jsonPath("$.categoryCounts.bakery").value(1))
        .andExpect(jsonPath("$.districts", org.hamcrest.Matchers.hasItem("Другой район")));
    mvc.perform(get("/api/v2/offers").param("district", "Другой район").param("category", "bakery"))
        .andExpect(jsonPath("$.totalElements").value(0))
        .andExpect(jsonPath("$.categoryCounts.ready").value(1));
    mvc.perform(get("/api/v2/offers").param("ids", sold).param("includeUnavailable", "true"))
        .andExpect(jsonPath("$.items[0].quantityLeft").value(0));
    mvc.perform(
            get("/api/v2/offers")
                .param("ids", cheap + "," + ready)
                .param("size", "1")
                .param("page", "1"))
        .andExpect(jsonPath("$.totalElements").value(2))
        .andExpect(jsonPath("$.items", hasSize(1)));
    mvc.perform(get("/api/v2/offers").param("ids", "unknown"))
        .andExpect(jsonPath("$.totalElements").value(0));
    jdbc.update(
        "update offers set ends_at = ? where id = ?",
        java.sql.Timestamp.from(Instant.now().plusSeconds(14400)),
        ready);
    jdbc.update(
        "update offers set ends_at = ? where id = ?",
        java.sql.Timestamp.from(Instant.now().plusSeconds(3600)),
        cheap);
    mvc.perform(get("/api/v2/offers").param("soon", "true"))
        .andExpect(jsonPath("$.totalElements").value(1));
    jdbc.update("update offers set price = ?, quantity_left = ? where id = ?", 525, 1, cheap);
    mvc.perform(get("/api/offers/" + cheap))
        .andExpect(jsonPath("$.price").value(525))
        .andExpect(jsonPath("$.quantityLeft").value(1));
    mvc.perform(get("/api/v2/offers").param("maxPrice", "-1")).andExpect(status().isBadRequest());
  }

  @Test
  void priceRangeAndPickupNowApplyToCountsFacetsAndPages() throws Exception {
    String current = createOffer("Можно забрать", "ready", 700, 2);
    String future = createOffer("Позже", "bakery", 900, 2);
    createOffer("Дешевле бюджета", "bakery", 400, 2);
    Instant now = Instant.now();
    jdbc.update(
        "update offers set pickup_starts_at = ? where id = ?",
        java.sql.Timestamp.from(now.minusSeconds(60)),
        current);
    jdbc.update(
        "update offers set pickup_starts_at = ? where id = ?",
        java.sql.Timestamp.from(now.plusSeconds(600)),
        future);
    mvc.perform(
            get("/api/v2/offers")
                .param("minPrice", "600")
                .param("maxPrice", "900")
                .param("size", "1"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(2))
        .andExpect(jsonPath("$.items", hasSize(1)))
        .andExpect(jsonPath("$.categoryCounts.ready").value(1))
        .andExpect(jsonPath("$.categoryCounts.bakery").value(1));
    mvc.perform(get("/api/v2/offers").param("minPrice", "600").param("availableNow", "true"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(1))
        .andExpect(jsonPath("$.items[0].id").value(current))
        .andExpect(jsonPath("$.categoryCounts.bakery").value(0));
    mvc.perform(get("/api/v2/offers").param("minPrice", "700").param("maxPrice", "700"))
        .andExpect(jsonPath("$.totalElements").value(1));
    mvc.perform(get("/api/v2/offers").param("minPrice", "900").param("maxPrice", "600"))
        .andExpect(status().isBadRequest());
    mvc.perform(get("/api/v2/offers").param("minPrice", "-1")).andExpect(status().isBadRequest());
  }

  @Test
  void geographicFilteringUsesCoordinatesBeforeCountsPagingAndDistanceSort() throws Exception {
    String near = createOffer("Близко", "bakery", 700, 2);
    String medium = createOffer("Дальше", "ready", 900, 2);
    String far = createOffer("За радиусом", "ready", 1200, 2);
    createOffer("Без координат", "bakery", 500, 2);
    // Deliberately synthetic coordinates confined to this disposable test database.
    jdbc.update("update offers set latitude = 0, longitude = 0.005 where id = ?", near);
    jdbc.update("update offers set latitude = 0, longitude = 0.02 where id = ?", medium);
    jdbc.update("update offers set latitude = 0, longitude = 0.04 where id = ?", far);
    mvc.perform(
            get("/api/v2/offers")
                .param("nearby", "true")
                .param("radiusKm", "3")
                .param("sort", "distance")
                .param("size", "1")
                .header("X-User-Latitude", "0")
                .header("X-User-Longitude", "0"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(2))
        .andExpect(jsonPath("$.items[0].id").value(near))
        .andExpect(
            jsonPath("$.items[0].userDistanceKm", org.hamcrest.Matchers.closeTo(0.556, 0.002)))
        .andExpect(jsonPath("$.categoryCounts.bakery").value(1))
        .andExpect(jsonPath("$.withoutCoordinates").value(1))
        .andExpect(jsonPath("$.priceBounds.min").value(700))
        .andExpect(jsonPath("$.priceBounds.max").value(900));
    mvc.perform(
            get("/api/v2/offers")
                .param("nearby", "true")
                .param("radiusKm", "1")
                .header("X-User-Latitude", "0")
                .header("X-User-Longitude", "0"))
        .andExpect(jsonPath("$.totalElements").value(1));
    mvc.perform(
            get("/api/v2/offers")
                .param("nearby", "true")
                .param("radiusKm", "5")
                .param("sort", "distance")
                .param("page", "1")
                .param("size", "1")
                .header("X-User-Latitude", "0")
                .header("X-User-Longitude", "0"))
        .andExpect(jsonPath("$.totalElements").value(3))
        .andExpect(jsonPath("$.items[0].id").value(medium));
    mvc.perform(get("/api/v2/offers").param("nearby", "true")).andExpect(status().isBadRequest());
    mvc.perform(get("/api/v2/offers").param("radiusKm", "2")).andExpect(status().isBadRequest());
    mvc.perform(
            get("/api/v2/offers")
                .param("nearby", "true")
                .header("X-User-Latitude", "91")
                .header("X-User-Longitude", "0"))
        .andExpect(status().isBadRequest());
    mvc.perform(get("/api/v2/offers").param("sort", "distance")).andExpect(status().isBadRequest());
    mvc.perform(get("/api/v2/offers").param("minPrice", "800"))
        .andExpect(jsonPath("$.priceBounds.min").value(500));
  }

  @Test
  void searchTreatsSqlWildcardsLiterallyAndSupportsDiscountSort() throws Exception {
    createOffer("100% хлеб", "bakery", 800, 2);
    createOffer("Обычный хлеб", "bakery", 600, 2);
    mvc.perform(get("/api/offers").param("q", "%"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(1)))
        .andExpect(jsonPath("$[0].title").value("100% хлеб"));
    mvc.perform(get("/api/offers").param("q", "_"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(0)));
    mvc.perform(get("/api/offers").param("q", "АСТАНА").param("sort", "discount"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(2)));
  }

  @Autowired jakarta.persistence.EntityManagerFactory entityManagerFactory;
  @Autowired org.springframework.core.env.Environment environment;

  @Test
  void allergenMappingDoesNotIssueOneQueryPerOffer() throws Exception {
    for (int i = 0; i < 12; i++) createOffer("Предложение " + i, "bakery", 750, 3);
    var statistics =
        entityManagerFactory.unwrap(org.hibernate.SessionFactory.class).getStatistics();
    statistics.clear();
    mvc.perform(get("/api/offers"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(12)))
        .andExpect(jsonPath("$[11].allergens[0]").value("Глютен"));
    assertThat(statistics.getPrepareStatementCount()).isEqualTo(2);
  }

  @Test
  void reservationPriceSnapshotSurvivesOfferPriceChange() throws Exception {
    String offerId = createOffer("Цена", "bakery", 750, 3);
    String result =
        mvc.perform(
                post("/api/reservations")
                    .with(jwt())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(mapper.writeValueAsString(Map.of("offerId", offerId, "quantity", 2))))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    jdbc.update("update offers set price = ?, minimum_price = ? where id = ?", 500, 500, offerId);
    mvc.perform(get("/api/reservations/" + mapper.readTree(result).get("id").asText()).with(jwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.unitPrice").value(750))
        .andExpect(jsonPath("$.totalPrice").value(1500));
  }

  @Test
  void healthProbesAndCorrelationAreAvailableWithoutLeakingMonitoringDetails() throws Exception {
    mvc.perform(get("/actuator/health/readiness").header("X-Request-ID", "untrusted"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("UP"))
        .andExpect(jsonPath("$.components").doesNotExist())
        .andExpect(
            header().string("X-Request-ID", org.hamcrest.Matchers.matchesPattern("[a-f0-9-]{36}")));
    mvc.perform(get("/actuator/metrics")).andExpect(status().isNotFound());
  }

  @Test
  void defaultCorsDoesNotAllowUnknownOrigins() throws Exception {
    mvc.perform(
            options("/api/reservations")
                .header("Origin", "https://untrusted.example.invalid")
                .header("Access-Control-Request-Method", "POST"))
        .andExpect(status().isForbidden());
  }

  @Test
  void trustedCorsOriginCanSendAnIdempotencyKey() throws Exception {
    mvc.perform(
            options("/api/reservations")
                .header("Origin", "https://frontend.example.invalid")
                .header("Access-Control-Request-Method", "POST")
                .header(
                    "Access-Control-Request-Headers", "authorization,content-type,idempotency-key"))
        .andExpect(status().isOk())
        .andExpect(
            header()
                .string(
                    "Access-Control-Allow-Headers",
                    org.hamcrest.Matchers.containsString("idempotency-key")))
        .andExpect(header().doesNotExist("Access-Control-Allow-Credentials"));
  }

  @Test
  void openApiDocumentsCustomerAndAdminAuthentication() throws Exception {
    if (!environment.getProperty("springdoc.api-docs.enabled", Boolean.class, false)) {
      mvc.perform(get("/v3/api-docs")).andExpect(status().isNotFound());
      return;
    }
    mvc.perform(get("/v3/api-docs"))
        .andExpect(status().isOk())
        .andExpect(
            jsonPath("$.paths['/api/reservations'].post.security[0].customerBearer").isArray())
        .andExpect(jsonPath("$.paths['/api/admin/offers'].post.security[0].adminKey").isArray());
  }

  @Autowired io.micrometer.core.instrument.MeterRegistry registry;

  @Test
  void reservationMetricsCountCommittedAndRolledBackTransactions() throws Exception {
    String id = createOffer("Метрики", "ready", 750, 1);
    double beforeCommitted =
        registry.counter("damtap.reservation.transactions", "outcome", "committed").count();
    double beforeRolledBack =
        registry.counter("damtap.reservation.transactions", "outcome", "rolled_back").count();
    mvc.perform(
            post("/api/reservations")
                .with(jwt())
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("offerId", id, "quantity", 1))))
        .andExpect(status().isCreated());
    mvc.perform(
            post("/api/reservations")
                .with(jwt())
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("offerId", id, "quantity", 1))))
        .andExpect(status().isConflict());
    assertThat(registry.counter("damtap.reservation.transactions", "outcome", "committed").count())
        .isEqualTo(beforeCommitted + 1);
    assertThat(
            registry.counter("damtap.reservation.transactions", "outcome", "rolled_back").count())
        .isEqualTo(beforeRolledBack + 1);
  }

  private String createdReservationId(String offer, String key) throws Exception {
    var response =
        reserve(offer, 1, null, key, "history-owner")
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return mapper.readTree(response).get("id").asText();
  }

  ResultActions reserve(
      String offer, int quantity, @Nullable Number price, String key, String customer)
      throws Exception {
    var body = mapper.createObjectNode().put("offerId", offer).put("quantity", quantity);
    if (price != null) body.set("expectedUnitPrice", mapper.valueToTree(price));
    return mvc.perform(
        post("/api/reservations")
            .with(jwt().jwt(token -> token.subject(customer)))
            .with(
                request -> {
                  request.setRemoteAddr(clientAddress);
                  return request;
                })
            .header("Idempotency-Key", key)
            .contentType(MediaType.APPLICATION_JSON)
            .content(mapper.writeValueAsString(body)));
  }

  String createOffer(String title, String category, int price, int quantity) throws Exception {
    String response =
        mvc.perform(
                post("/api/admin/offers")
                    .header("X-Admin-Key", KEY)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        mapper.writeValueAsString(offerInput(title, category, price, quantity))))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    JsonNode json = mapper.readTree(response);
    return json.get("id").asText();
  }

  private OfferModels.OfferInput offerInput(
      String title, String category, int price, int quantity) {
    return new OfferModels.OfferInput(
        title,
        "Пекарня Le Pain",
        category,
        "Есильский район",
        "ул. Достык, 5",
        "/images/food/chocolate-croissant.webp",
        0.8,
        price,
        price * 2,
        Instant.now().plusSeconds(7200),
        Instant.now().plusSeconds(900),
        "Забрать у кассы",
        quantity,
        List.of("Глютен"));
  }
}

package kz.damtap.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.*;
import java.util.List;
import java.util.Map;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.lang.Nullable;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@SpringBootTest(
    properties = {
      "spring.datasource.url=jdbc:h2:mem:partner-marketplace;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000",
      "spring.jpa.hibernate.ddl-auto=create-drop",
      "app.seed-demo=false",
      "app.admin-key=marketplace-test-key",
      "app.admin-oidc-subjects=marketplace-admin",
      "app.public-write-limit-per-minute=1000",
      "app.admin-attempts-per-minute=1000",
      "app.global-write-limit-per-minute=1000"
    })
@AutoConfigureMockMvc
class PartnerMarketplaceTest {
  private static final Instant BEFORE = Instant.parse("2027-01-04T05:00:00Z");
  static final Instant START = Instant.parse("2027-01-04T06:00:00Z");
  static final Instant END = Instant.parse("2027-01-04T08:00:00Z");
  private static final String ROOT = "/api/partner/restaurants/";
  private static final String ADMIN = "marketplace-test-key";

  @Autowired MockMvc mvc;
  @Autowired ObjectMapper mapper;
  @Autowired JdbcTemplate jdbc;
  @Autowired TestClock clock;

  @BeforeEach
  void start() {
    clock.current = BEFORE;
  }

  @AfterEach
  void cleanup() {
    var managedOffers = "select id from offers where restaurant_id is not null";
    for (String table : List.of("reservations", "offer_price_history", "offer_allergens")) {
      jdbc.update("delete from " + table + " where offer_id in (" + managedOffers + ")");
    }
    jdbc.update("delete from offers where restaurant_id is not null");
    jdbc.update("delete from location_hours");
    jdbc.update("delete from restaurant_locations");
    jdbc.update("delete from restaurant_members");
    jdbc.update("delete from restaurants");
    jdbc.update("delete from partner_applications where venue like 'Kitchen %'");
  }

  @Test
  void staffPublishesAndOnlyOneConcurrentPickupUsesTheCustomerCode() throws Exception {
    Tenant tenant = tenant("owner");
    member(tenant, "owner", "staff").andExpect(status().isOk());
    String offer = draft(tenant, "staff");
    String id = publishAndBook(tenant, offer, "staff", "buyer");
    issue(id, "buyer").andExpect(status().isConflict());
    clock.current = START;
    issue(id, "outsider").andExpect(status().isNotFound());
    String original = json(issue(id, "buyer").andExpect(status().isOk())).path("code").asText();
    String code =
        json(issue(id, "buyer")
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store")))
            .path("code")
            .asText();
    assertThat(code).isNotEqualTo(original);
    pickup(tenant, id, "staff", original).andExpect(status().isConflict());
    String stored =
        jdbc.queryForObject(
            "select pickup_code_hash from reservations where id = ?",
            String.class,
            java.util.UUID.fromString(id));
    assertThat(stored).hasSize(64).doesNotContain(code);

    var pool = Executors.newFixedThreadPool(2);
    var ready = new CountDownLatch(1);
    Callable<Integer> redeem =
        () -> {
          assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
          return pickup(tenant, id, "staff", code).andReturn().getResponse().getStatus();
        };
    try {
      var first = pool.submit(redeem);
      var second = pool.submit(redeem);
      ready.countDown();
      assertThat(List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS)))
          .containsExactlyInAnyOrder(200, 409);
    } finally {
      pool.shutdownNow();
      assertThat(pool.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
    }
    mvc.perform(get("/api/reservations/" + id).with(jwt().jwt(t -> t.subject("buyer"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("PICKED_UP"))
        .andExpect(jsonPath("$.unitPrice").value(700));
    assertThat(
            jdbc.queryForObject(
                "select pickup_code_hash from reservations where id = ?",
                String.class,
                java.util.UUID.fromString(id)))
        .isNull();
    issue(id, "buyer").andExpect(status().isConflict());
  }

  @Test
  void tenantScopesAllManagementAndOwnerControlsMembership() throws Exception {
    Tenant a = tenant("alice");
    Tenant b = tenant("bob");
    mvc.perform(get(ROOT + a.id() + "/offers")).andExpect(status().isServiceUnavailable());
    member(a, "alice", "staff").andExpect(status().isOk());
    member(a, "staff", "third").andExpect(status().isForbidden());
    member(a, "bob", "third").andExpect(status().isNotFound());
    String offer = draft(a, "staff");
    action(b, offer, "publish", "bob").andExpect(status().isNotFound());
    String id = publishAndBook(a, offer, "staff", "buyer");
    mvc.perform(get(ROOT + b.id() + "/reservations").with(jwt().jwt(t -> t.subject("bob"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(0));
    clock.current = START;
    String code = json(issue(id, "buyer").andExpect(status().isOk())).path("code").asText();
    pickup(b, id, "bob", code).andExpect(status().isNotFound());
    mvc.perform(post("/api/admin/reservations/" + id + "/pickup").header("X-Admin-Key", ADMIN))
        .andExpect(status().isConflict());
    send(post(ROOT + a.id() + "/members/revoke"), "alice", Map.of("subject", "staff"))
        .andExpect(status().isNoContent());
    pickup(a, id, "staff", code).andExpect(status().isNotFound());
    pickup(a, id, "alice", code).andExpect(status().isOk());
  }

  @Test
  void withdrawnOfferHonorsAnExistingReservationAndOverdueBookingsCanBecomeNoShow()
      throws Exception {
    Tenant a = tenant("alice");
    String offer = draft(a, "alice");
    String id = publishAndBook(a, offer, "alice", "buyer");
    send(post(ROOT + a.id() + "/reservations/" + id + "/no-show"), "alice", null)
        .andExpect(status().isConflict());
    action(a, offer, "withdraw", "alice")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("WITHDRAWN"));
    mvc.perform(get("/api/offers/" + offer)).andExpect(status().isNotFound());
    book(offer, "other").andExpect(status().isNotFound());
    action(a, offer, "publish", "alice").andExpect(status().isConflict());

    clock.current = START;
    String code = json(issue(id, "buyer").andExpect(status().isOk())).path("code").asText();
    clock.current = END;
    pickup(a, id, "alice", code).andExpect(status().isConflict());
    mvc.perform(get("/api/v2/reservations").with(jwt().jwt(t -> t.subject("buyer"))))
        .andExpect(jsonPath("$.items[0].status").value("EXPIRED"));
    send(post(ROOT + a.id() + "/reservations/" + id + "/no-show"), "alice", null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("NO_SHOW"));
    send(post(ROOT + a.id() + "/reservations/" + id + "/no-show"), "alice", null)
        .andExpect(status().isConflict());
    mvc.perform(get("/api/reservations/" + id).with(jwt().jwt(t -> t.subject("buyer"))))
        .andExpect(jsonPath("$.status").value("NO_SHOW"))
        .andExpect(jsonPath("$.unitPrice").value(700));
  }

  @Test
  void invalidCollectionsReachBeanValidation() throws Exception {
    var tenant = tenant("owner");
    var draft = new java.util.HashMap<>(offerInput(tenant.location()));
    draft.put("allergens", java.util.Collections.singletonList(null));
    send(post(ROOT + tenant.id() + "/offers"), "owner", draft)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors['allergens[0]']").exists());

    send(
            post(ROOT + tenant.id() + "/locations"),
            "owner",
            Map.of("name", "Location", "district", "Centre", "address", "Main Street"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.hours").exists());
  }

  @Test
  void stockAdjustmentRejectsUnknownInitialInventory() throws Exception {
    var tenant = tenant("owner");
    var offer = draft(tenant, "owner");
    action(tenant, offer, "publish", "owner").andExpect(status().isOk());
    jdbc.update("update offers set initial_quantity = null where id = ?", offer);
    send(post(ROOT + tenant.id() + "/offers/" + offer + "/stock"), "owner", Map.of("adjustment", 1))
        .andExpect(status().isConflict());
    assertThat(
            jdbc.queryForObject(
                "select quantity_left from offers where id = ?", Integer.class, offer))
        .isEqualTo(3);
  }

  @Test
  void authenticatedRequestsWithoutJwtOrAdminSubjectFailClosed() throws Exception {
    mvc.perform(
            get("/api/reservations")
                .with(
                    org.springframework.security.test.web.servlet.request
                        .SecurityMockMvcRequestPostProcessors.user("buyer")))
        .andExpect(status().isUnauthorized());
    mvc.perform(
            get("/api/administration/partner-applications")
                .with(jwt().jwt(token -> token.claims(claims -> claims.remove("sub")))))
        .andExpect(status().isForbidden());
  }

  @Test
  void stockAndPricingRespectThePublishedOfferAndKeepTheOriginalReceipt() throws Exception {
    Tenant a = tenant("alice");
    String offer = draft(a, "alice");
    String id = publishAndBook(a, offer, "alice", "buyer");
    String path = ROOT + a.id() + "/offers/" + offer;
    send(post(path + "/stock"), "alice", Map.of("adjustment", -2))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("SOLD_OUT"));
    send(post(path + "/stock"), "alice", Map.of("adjustment", -1)).andExpect(status().isConflict());
    send(post(path + "/stock"), "alice", Map.of("adjustment", 1))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("PUBLISHED"));
    send(put(path), "alice", offerInput(a.location())).andExpect(status().isConflict());
    send(
            post(path + "/pricing"),
            "alice",
            Map.of("price", 650, "minimumPrice", 600, "reason", "Evening price"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.offer.price").value(650));
    mvc.perform(get(path + "/price-history").with(jwt().jwt(t -> t.subject("alice"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(1));
    mvc.perform(get("/api/reservations/" + id).with(jwt().jwt(t -> t.subject("buyer"))))
        .andExpect(jsonPath("$.unitPrice").value(700));
  }

  @Test
  void draftAndLocationEditsAreValidatedAndScoped() throws Exception {
    Tenant a = tenant("alice");
    Tenant b = tenant("bob");
    String location = ROOT + a.id() + "/locations/" + a.location();
    var hours = List.of(Map.of("dayOfWeek", 1, "opensAt", "10:00", "closesAt", "18:00"));
    send(
            put(location),
            "bob",
            Map.of(
                "name", "New name", "district", "Centre", "address", "New Street", "hours", hours))
        .andExpect(status().isNotFound());
    send(
            put(location),
            "alice",
            Map.of(
                "name",
                "New name",
                "district",
                "Centre",
                "address",
                "New Street",
                "hours",
                List.of(Map.of("dayOfWeek", 1, "opensAt", "18:00", "closesAt", "10:00"))))
        .andExpect(status().isBadRequest());
    send(
            put(location),
            "alice",
            Map.of(
                "name", "New name", "district", "Centre", "address", "New Street", "hours", hours))
        .andExpect(status().isOk());
    mvc.perform(get(ROOT + a.id() + "/locations").with(jwt().jwt(t -> t.subject("alice"))))
        .andExpect(jsonPath("$.items[0].hours[0].dayOfWeek").value(1));
    mvc.perform(get(ROOT + a.id() + "/members").with(jwt().jwt(t -> t.subject("alice"))))
        .andExpect(jsonPath("$.totalElements").value(1));
    send(post(ROOT + a.id() + "/offers"), "alice", offerInput(b.location()))
        .andExpect(status().isNotFound());
    String id = draft(a, "alice");
    var edited = new java.util.HashMap<>(offerInput(a.location()));
    edited.put("price", 690);
    send(put(ROOT + a.id() + "/offers/" + id), "alice", edited)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.offer.price").value(690));
    mvc.perform(get(ROOT + a.id() + "/offers").with(jwt().jwt(t -> t.subject("alice"))))
        .andExpect(jsonPath("$.items[0].status").value("DRAFT"));
    mvc.perform(get("/api/v2/offers").param("includeUnavailable", "true").param("ids", id))
        .andExpect(jsonPath("$.totalElements").value(0));
    action(a, id, "publish", "alice").andExpect(jsonPath("$.offer.address").value("New Street"));
  }

  Tenant tenant(String subject) throws Exception {
    String email = subject + "@example.invalid";
    var applied =
        json(
            mvc.perform(
                    post("/api/partner-applications")
                        .with(
                            jwt()
                                .jwt(
                                    t ->
                                        t.subject(subject)
                                            .claim("email", email)
                                            .claim("email_verified", true)))
                        .contentType("application/json")
                        .content(
                            mapper.writeValueAsString(
                                Map.of("venue", "Kitchen " + subject, "email", email))))
                .andExpect(status().isCreated()));
    var approval = "/api/admin/partner-applications/" + applied.path("id").asText() + "/approve";
    var restaurant =
        json(mvc.perform(post(approval).header("X-Admin-Key", ADMIN)).andExpect(status().isOk()));
    String id = restaurant.path("id").asText();
    mvc.perform(post(approval).header("X-Admin-Key", ADMIN)).andExpect(jsonPath("$.id").value(id));
    var oidcApproval = approval.replace("/admin/", "/administration/");
    mvc.perform(post(oidcApproval).with(jwt().jwt(t -> t.subject(subject).claim("role", "ADMIN"))))
        .andExpect(status().isForbidden());
    mvc.perform(post(oidcApproval).with(jwt().jwt(t -> t.subject("marketplace-admin"))))
        .andExpect(jsonPath("$.id").value(id));
    mvc.perform(
            get("/api/administration/partner-applications")
                .with(jwt().jwt(t -> t.subject("marketplace-admin"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items").isArray());
    var location =
        json(
            send(
                    post(ROOT + id + "/locations"),
                    subject,
                    Map.of(
                        "name",
                        "Location",
                        "district",
                        "Centre",
                        "address",
                        "Main Street",
                        "hours",
                        List.of(Map.of("dayOfWeek", 1, "opensAt", "10:00", "closesAt", "18:00"))))
                .andExpect(status().isCreated()));
    mvc.perform(get("/api/partner/restaurants").with(jwt().jwt(t -> t.subject(subject))))
        .andExpect(jsonPath("$.items[0].role").value("OWNER"));
    return new Tenant(id, location.path("id").asText());
  }

  String draft(Tenant tenant, String actor) throws Exception {
    return json(send(post(ROOT + tenant.id() + "/offers"), actor, offerInput(tenant.location()))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.status").value("DRAFT")))
        .path("offer")
        .path("id")
        .asText();
  }

  String publishAndBook(Tenant a, String offer, String actor, String buyer) throws Exception {
    mvc.perform(get("/api/offers/" + offer)).andExpect(status().isNotFound());
    book(offer, buyer).andExpect(status().isNotFound());
    action(a, offer, "publish", actor)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("PUBLISHED"));
    mvc.perform(get("/api/offers/" + offer)).andExpect(status().isOk());
    return json(book(offer, buyer).andExpect(status().isCreated())).path("id").asText();
  }

  private ResultActions action(Tenant tenant, String offer, String operation, String subject)
      throws Exception {
    return send(post(ROOT + tenant.id() + "/offers/" + offer + "/" + operation), subject, null);
  }

  ResultActions book(String offer, String subject) throws Exception {
    return send(
        post("/api/reservations").header("Idempotency-Key", "marketplace-workflow"),
        subject,
        Map.of("offerId", offer, "quantity", 1, "expectedUnitPrice", 700));
  }

  private ResultActions pickup(Tenant tenant, String id, String staff, String code)
      throws Exception {
    return send(
        post(ROOT + tenant.id() + "/reservations/" + id + "/pickup"), staff, Map.of("code", code));
  }

  ResultActions issue(String id, String buyer) throws Exception {
    return send(post("/api/reservations/" + id + "/pickup-code"), buyer, null);
  }

  private ResultActions member(Tenant a, String owner, String staff) throws Exception {
    return send(post(ROOT + a.id() + "/members"), owner, Map.of("subject", staff));
  }

  private ResultActions send(
      MockHttpServletRequestBuilder request, String subject, @Nullable Object data)
      throws Exception {
    request.with(jwt().jwt(token -> token.subject(subject)));
    if (data != null)
      request.contentType("application/json").content(mapper.writeValueAsString(data));
    return mvc.perform(request);
  }

  JsonNode json(ResultActions response) throws Exception {
    return mapper.readTree(response.andReturn().getResponse().getContentAsString());
  }

  private static Map<String, Object> offerInput(String location) {
    return Map.ofEntries(
        Map.entry("locationId", location),
        Map.entry("title", "Surplus bread"),
        Map.entry("category", "bakery"),
        Map.entry("image", "/images/food/chocolate-croissant.webp"),
        Map.entry("price", 700),
        Map.entry("oldPrice", 1200),
        Map.entry("minimumPrice", 600),
        Map.entry("quantity", 3),
        Map.entry("pickupStartsAt", START.toString()),
        Map.entry("endsAt", END.toString()),
        Map.entry("pickupInstructions", "Counter"),
        Map.entry("allergens", List.of("Глютен")),
        Map.entry("pricingMode", "STATIC"));
  }

  record Tenant(String id, String location) {}

  @TestConfiguration
  static class TimeConfiguration {
    @Bean
    @Primary
    TestClock marketplaceClock() {
      return new TestClock();
    }
  }

  static class TestClock extends Clock {
    volatile Instant current = BEFORE;

    @Override
    public ZoneId getZone() {
      return ZoneOffset.UTC;
    }

    @Override
    public Clock withZone(ZoneId zone) {
      return Clock.fixed(current, zone);
    }

    @Override
    public Instant instant() {
      return current;
    }
  }
}

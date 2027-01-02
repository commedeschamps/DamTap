package kz.damtap.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.*;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.*;
import javax.imageio.ImageIO;
import kz.damtap.backend.customer.NotificationWorker;
import kz.damtap.backend.offer.OfferPhotos;
import kz.damtap.backend.shared.CustomerActivity;
import kz.damtap.backend.shared.CustomerActivity.Type;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.lang.Nullable;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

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

  @TempDir static Path photos;

  @DynamicPropertySource
  static void photoDirectory(DynamicPropertyRegistry registry) {
    registry.add("app.photos.directory", () -> photos.toString());
    registry.add("app.customer-outbox.delay", () -> "PT1H");
  }

  @Autowired MockMvc mvc;
  @Autowired ObjectMapper mapper;
  @Autowired JdbcTemplate jdbc;
  @Autowired TestClock clock;
  @Autowired OfferPhotos offerPhotos;
  @Autowired NotificationWorker notificationWorker;
  @Autowired CustomerActivity customerActivity;
  @Autowired PlatformTransactionManager customerTransactions;

  @BeforeEach
  void start() {
    clock.current = BEFORE;
  }

  @AfterEach
  void cleanup() {
    jdbc.update("delete from customer_notifications");
    jdbc.update("delete from customer_outbox");
    jdbc.update("delete from restaurant_followers");
    jdbc.update("delete from reservation_disputes");
    jdbc.update("delete from reservation_payment_events");
    jdbc.update("delete from offer_stock_movements");
    jdbc.update("delete from offer_reconciliations");
    jdbc.update("delete from restaurant_day_events");
    var managedOffers = "select id from offers where restaurant_id is not null";
    for (String table : List.of("reservations", "offer_price_history", "offer_allergens")) {
      jdbc.update("delete from " + table + " where offer_id in (" + managedOffers + ")");
    }
    jdbc.update("delete from offers where restaurant_id is not null");
    jdbc.update("delete from offer_photos");
    jdbc.update("delete from administration_events");
    jdbc.update("delete from location_hours");
    jdbc.update("delete from restaurant_locations");
    jdbc.update("delete from restaurant_members");
    jdbc.update("delete from restaurants");
    jdbc.update("delete from partner_applications where venue like 'Kitchen %'");
  }

  @Test
  void operationalCsvExportEnforcesMembershipAndReturnsAnonymizedAttachment() throws Exception {
    String owner = "csv-export-owner";
    String outsider = "csv-export-outsider";
    var restaurant = tenant(owner);
    String offer = draft(restaurant, owner);
    action(restaurant, offer, "publish", owner).andExpect(status().isOk());
    String exportPath = ROOT + restaurant.id() + "/analytics/operations/export";

    send(get(exportPath).param("from", "2027-01-04").param("to", "2027-01-05"), outsider, null)
        .andExpect(status().isNotFound());
    send(get(exportPath).param("from", "2027-01-04").param("to", "2027-01-04"), owner, null)
        .andExpect(status().isBadRequest());

    var response =
        send(get(exportPath).param("from", "2027-01-04").param("to", "2027-01-05"), owner, null)
            .andExpect(status().isOk())
            .andExpect(content().contentTypeCompatibleWith("text/csv"))
            .andExpect(
                header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")))
            .andExpect(
                header()
                    .string(
                        "Content-Disposition",
                        "attachment; filename=\"damtap-operations-2027-01-04-to-2027-01-05.csv\""))
            .andReturn()
            .getResponse();

    String csv = response.getContentAsString();
    assertThat(csv)
        .startsWith("from,to,time_zone,location_id,cohort,")
        .contains("2027-01-04,2027-01-05,Asia/Almaty,,ALL,1,")
        .contains("2027-01-04,2027-01-05,Asia/Almaty,,STATIC,1,")
        .doesNotContain(owner)
        .doesNotContain("@example");
  }

  @Test
  void customerFavoritesAndPreferencesAreOwnedAndImportsRespectRemoval() throws Exception {
    String root = "/api/customer";
    String owner = "customer-favorite-owner";
    String buyer = "customer-favorite-buyer";
    var restaurant = tenant(owner);
    String offer = draft(restaurant, owner);
    action(restaurant, offer, "publish", owner).andExpect(status().isOk());

    mvc.perform(get(root + "/profile")).andExpect(status().isServiceUnavailable());
    var importInput = Map.of("ids", List.of(offer, offer, "missing-offer"));
    send(post(root + "/favorites/import"), buyer, importInput)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(1));
    send(post(root + "/favorites/import"), buyer, importInput)
        .andExpect(jsonPath("$[0]").value(offer))
        .andExpect(jsonPath("$.length()").value(1));
    send(get(root + "/profile"), owner, null).andExpect(jsonPath("$.favorites").isEmpty());

    send(post(root + "/favorites"), buyer, Map.of("id", offer, "selected", false))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$").isEmpty());
    send(post(root + "/favorites/import"), buyer, importInput).andExpect(jsonPath("$").isEmpty());
    send(post(root + "/favorites"), buyer, Map.of("id", offer, "selected", true))
        .andExpect(jsonPath("$[0]").value(offer));

    send(
            post(root + "/preferences"),
            buyer,
            Map.of(
                "language",
                "kk",
                "pickupReminders",
                false,
                "newOfferNotifications",
                true,
                "categories",
                List.of("bakery")))
        .andExpect(status().isOk());
    send(get(root + "/profile"), buyer, null)
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(jsonPath("$.preferences.language").value("kk"))
        .andExpect(jsonPath("$.preferences.pickupReminders").value(false))
        .andExpect(jsonPath("$.favorites[0]").value(offer));
    send(get(root + "/profile"), owner, null)
        .andExpect(jsonPath("$.preferences.language").value("ru"));
    send(get(root + "/recommendations"), buyer, null).andExpect(jsonPath("$[0].id").value(offer));
  }

  @Test
  void notificationsSurviveAClaimAndRespectReservationStateAndInboxOwnership() throws Exception {
    String owner = "customer-notice-owner";
    String buyer = "customer-notice-buyer";
    String late = "customer-notice-late";
    String permanent = "customer-notice-active";
    String disabled = "customer-notice-disabled";
    var restaurant = tenant(owner);
    String offer = draft(restaurant, owner);
    String booking = publishAndBook(restaurant, offer, owner, buyer);
    book(offer, late).andExpect(status().isCreated());
    book(offer, permanent).andExpect(status().isCreated());

    String notices = "/api/customer/notifications";
    String key = "CONFIRMED/" + booking;
    jdbc.update(
        """
        update customer_outbox set attempts = 1, available_at = ?, lease = ? where event_key = ?
        """,
        Timestamp.from(clock.instant().plusSeconds(120)),
        UUID.randomUUID(),
        key);
    notificationWorker.runBatch();
    send(get(notices), buyer, null).andExpect(jsonPath("$.unread").value(0));

    clock.current = clock.instant().plusSeconds(121);
    notificationWorker.runBatch();
    String notice =
        json(send(get(notices), buyer, null)
                .andExpect(jsonPath("$.unread").value(1))
                .andExpect(jsonPath("$.items[0].type").value("CONFIRMED"))
                .andExpect(jsonPath("$.items[0].reservationId").value(booking)))
            .path("items")
            .get(0)
            .path("id")
            .asText();
    send(post(notices + "/" + notice + "/read"), late, Map.of("selected", true))
        .andExpect(jsonPath("$.unread").value(1));
    send(get(notices + "/unread"), buyer, null).andExpect(jsonPath("$.unread").value(1));
    send(post(notices + "/read-all"), buyer, Map.of("through", Long.parseLong(notice)))
        .andExpect(jsonPath("$.unread").value(0));
    send(post(notices + "/" + notice + "/read"), buyer, Map.of("selected", false))
        .andExpect(jsonPath("$.unread").value(1));

    jdbc.update(
        """
        update customer_outbox set state = 'PENDING', available_at = ?, attempts = 0
        where event_key = ?
        """,
        Timestamp.from(clock.instant()),
        key);
    send(post("/api/reservations/" + booking + "/cancel"), buyer, null).andExpect(status().isOk());
    send(
            post("/api/customer/preferences"),
            late,
            Map.of(
                "language",
                "ru",
                "pickupReminders",
                false,
                "newOfferNotifications",
                false,
                "categories",
                List.of()))
        .andExpect(status().isOk());
    // Re-use the freed portion for a customer who will pick up before the scheduled reminder runs.
    String extra = json(book(offer, disabled).andExpect(status().isCreated())).path("id").asText();
    clock.current = START;
    String code = json(issue(extra, disabled).andExpect(status().isOk())).path("code").asText();
    pickup(restaurant, extra, owner, code).andExpect(status().isOk());
    notificationWorker.runBatch();

    send(get(notices).param("size", "1"), buyer, null)
        .andExpect(jsonPath("$.unread").value(2))
        .andExpect(jsonPath("$.items[0].type").value("CANCELLED"))
        .andExpect(jsonPath("$.nextBefore").isString());
    send(get(notices), late, null).andExpect(jsonPath("$.unread").value(1));
    send(get(notices), permanent, null)
        .andExpect(jsonPath("$.items[0].type").value("PICKUP_REMINDER"));
    send(get(notices), disabled, null)
        .andExpect(jsonPath("$.unread").value(2))
        .andExpect(jsonPath("$.items[0].type").value("PICKED_UP"));

    String stale = "customer-notice-after-deadline";
    String newOffer = draft(restaurant, owner);
    publishAndBook(restaurant, newOffer, owner, stale);
    clock.current = END;
    notificationWorker.runBatch();
    send(get(notices), late, null).andExpect(jsonPath("$.items[0].type").value("EXPIRED"));

    send(get(notices), stale, null)
        .andExpect(jsonPath("$.unread").value(2))
        .andExpect(jsonPath("$.items[0].type").value("EXPIRED"));

    UUID rolledBack = UUID.randomUUID();
    new TransactionTemplate(customerTransactions)
        .executeWithoutResult(
            transaction -> {
              customerActivity.reservation(Type.CONFIRMED, rolledBack, START, START);
              transaction.setRollbackOnly();
            });
    assertThat(
            jdbc.queryForObject(
                "select count(*) from customer_outbox where reservation_id = ?",
                Integer.class,
                rolledBack))
        .isZero();

    UUID exhausted = UUID.randomUUID();
    new TransactionTemplate(customerTransactions)
        .executeWithoutResult(
            transaction -> customerActivity.reservation(Type.CONFIRMED, exhausted, END, END));
    jdbc.update("update customer_outbox set attempts = 5 where reservation_id = ?", exhausted);
    notificationWorker.runBatch();
    assertThat(
            jdbc.queryForObject(
                "select state from customer_outbox where reservation_id = ?",
                String.class,
                exhausted))
        .isEqualTo("FAILED");
  }

  @Test
  void publicRestaurantAndFollowNotificationsRespectVisibilityAndAggregatePublications()
      throws Exception {
    String owner = "customer-follow-owner";
    String buyer = "customer-follow-buyer";
    String silent = "customer-follow-silent";
    String paused = "customer-follow-paused";
    var restaurant = tenant(owner);
    String detail = "/api/restaurants/" + restaurant.id();
    String follow = "/api/customer/following/" + restaurant.id();
    for (String subject : List.of(buyer, silent, paused)) {
      send(post(follow), subject, Map.of("selected", true))
          .andExpect(jsonPath("$.following").value(true));
      send(
              post("/api/customer/preferences"),
              subject,
              Map.of(
                  "language",
                  "ru",
                  "pickupReminders",
                  true,
                  "newOfferNotifications",
                  !subject.equals(silent),
                  "categories",
                  List.of()))
          .andExpect(status().isOk());
    }
    send(post(follow), buyer, Map.of("selected", true)).andExpect(status().isOk());
    send(get("/api/customer/following"), buyer, null)
        .andExpect(jsonPath("$.totalElements").value(1));
    jdbc.update("update platform_accounts set suspended = true where subject = ?", paused);
    String first = draft(restaurant, owner);
    String second = draft(restaurant, owner);
    String hidden = draft(restaurant, owner);
    action(restaurant, first, "publish", owner).andExpect(status().isOk());
    action(restaurant, second, "publish", owner).andExpect(status().isOk());

    mvc.perform(get(detail))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.locations.items[0].hours.length()").value(1))
        .andExpect(jsonPath("$.offers.totalElements").value(2));
    mvc.perform(get("/api/offers/" + hidden)).andExpect(status().isNotFound());

    ExecutorService workers = Executors.newFixedThreadPool(2);
    try {
      var firstWorker = workers.submit(notificationWorker::runBatch);
      var secondWorker = workers.submit(notificationWorker::runBatch);
      firstWorker.get(10, TimeUnit.SECONDS);
      secondWorker.get(10, TimeUnit.SECONDS);
    } finally {
      workers.shutdownNow();
    }
    String notices = "/api/customer/notifications";
    send(get(notices), buyer, null)
        .andExpect(jsonPath("$.unread").value(1))
        .andExpect(jsonPath("$.items[0].type").value("NEW_OFFERS"));
    send(get(notices), silent, null).andExpect(jsonPath("$.unread").value(0));
    send(get(notices), paused, null).andExpect(status().isForbidden());
    jdbc.update("update platform_accounts set suspended = false where subject = ?", paused);
    send(get(notices), paused, null).andExpect(jsonPath("$.unread").value(0));

    send(
            post("/api/administration/restaurants/" + restaurant.id() + "/suspend"),
            "marketplace-admin",
            Map.of("reason", "Customer visibility test"))
        .andExpect(status().isNoContent());
    mvc.perform(get(detail)).andExpect(status().isNotFound());
    send(post(follow), buyer, Map.of("selected", false))
        .andExpect(jsonPath("$.following").value(false));
    send(post(follow), buyer, Map.of("selected", true)).andExpect(status().isNotFound());
  }

  @Test
  void photoUploadIsTenantScopedNormalizedAndPublicOnlyAfterPublication() throws Exception {
    String owner = "photo-owner";
    String staff = "photo-staff";
    var tenant = tenant(owner);
    var other = tenant("photo-other");
    member(tenant, owner, staff).andExpect(status().isOk());
    String root = ROOT + tenant.id() + "/offer-photos";
    var png = new ByteArrayOutputStream();
    ImageIO.write(new BufferedImage(1700, 100, BufferedImage.TYPE_INT_RGB), "PNG", png);

    imageUpload(root, staff, new byte[] {1, 2, 3}).andExpect(status().isBadRequest());
    imageUpload(root, staff, new byte[4 * 1024 * 1024 + 1]).andExpect(status().isPayloadTooLarge());
    imageUpload(root, "photo-other", png.toByteArray()).andExpect(status().isNotFound());
    String image = uploadPhoto(root, staff, png.toByteArray());
    String suffix = image.substring(image.lastIndexOf('/'));
    send(get(ROOT + other.id() + "/offer-photos" + suffix), "photo-other", null)
        .andExpect(status().isNotFound());
    mvc.perform(get(image)).andExpect(status().isNotFound());
    var preview =
        send(get(root + suffix), owner, null)
            .andExpect(status().isOk())
            .andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(content().contentType("image/jpeg"))
            .andReturn()
            .getResponse()
            .getContentAsByteArray();
    assertThat(ImageIO.read(new java.io.ByteArrayInputStream(preview)).getWidth()).isEqualTo(1600);

    var foreignDraft = new java.util.HashMap<>(offerInput(other.location()));
    foreignDraft.put("image", image);
    send(post(ROOT + other.id() + "/offers"), "photo-other", foreignDraft)
        .andExpect(status().isNotFound());
    var input = new java.util.HashMap<>(offerInput(tenant.location()));
    input.put("image", image);
    String offer =
        json(send(post(ROOT + tenant.id() + "/offers"), owner, input)
                .andExpect(status().isCreated()))
            .path("offer")
            .path("id")
            .asText();
    mvc.perform(get(image)).andExpect(status().isNotFound());
    action(tenant, offer, "publish", owner).andExpect(status().isOk());
    mvc.perform(get(image)).andExpect(status().isOk());
    String replacement = uploadPhoto(root, staff, png.toByteArray());
    send(
            put(ROOT + tenant.id() + "/offers/" + offer + "/photo"),
            staff,
            Map.of("image", replacement))
        .andExpect(status().isOk());
    mvc.perform(get(image)).andExpect(status().isNotFound());
    mvc.perform(get(replacement)).andExpect(status().isOk());
    clock.current = BEFORE.plus(Duration.ofHours(25));
    offerPhotos.cleanup();
    assertThat(photos.resolve(tenant.id()).resolve(suffix.substring(1))).doesNotExist();
    assertThat(jdbc.queryForObject("select count(*) from offer_photos", Integer.class))
        .isEqualTo(1);
    assertThat(
            Files.exists(
                photos
                    .resolve(tenant.id())
                    .resolve(replacement.substring(replacement.lastIndexOf('/') + 1))))
        .isTrue();
    send(
            post("/api/administration/restaurants/" + tenant.id() + "/suspend"),
            "marketplace-admin",
            Map.of("reason", "Review"))
        .andExpect(status().isNoContent());
    mvc.perform(get(replacement)).andExpect(status().isNotFound());
  }

  private String uploadPhoto(String path, String actor, byte[] png) throws Exception {
    return json(imageUpload(path, actor, png).andExpect(status().isCreated()))
        .path("image")
        .asText();
  }

  private ResultActions imageUpload(String path, String actor, byte[] bytes) throws Exception {
    return mvc.perform(
        post(path)
            .with(jwt().jwt(token -> token.subject(actor)))
            .contentType("image/png")
            .content(bytes));
  }

  @Test
  void pickupPaymentRemainsSeparateFromHandoffAndKeepsEveryCorrection() throws Exception {
    String owner = "payment-owner";
    String staff = "payment-staff";
    String buyer = "payment-buyer";
    var restaurant = tenant(owner);
    var other = tenant("payment-other");
    member(restaurant, owner, staff).andExpect(status().isOk());
    String order = publishAndBook(restaurant, draft(restaurant, owner), owner, buyer);
    String receipt = "/api/reservations/" + order;
    String payment = ROOT + restaurant.id() + "/reservations/" + order + "/payment";
    var input = paymentInput(0, 0);
    send(post(payment), staff, input).andExpect(status().isConflict());
    send(get(ROOT + other.id() + "/reservations/" + order + "/payment"), "payment-other", null)
        .andExpect(status().isNotFound());

    clock.current = START;
    String code = json(issue(order, buyer)).path("code").asText();
    pickup(restaurant, order, staff, code)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.paidAmountKzt").doesNotExist());
    var workers = Executors.newFixedThreadPool(2);
    try {
      var first =
          workers.submit(() -> send(post(payment), staff, input).andExpect(status().isOk()));
      var second =
          workers.submit(() -> send(post(payment), staff, input).andExpect(status().isOk()));
      assertThat(json(first.get(10, TimeUnit.SECONDS)))
          .isEqualTo(json(second.get(10, TimeUnit.SECONDS)));
    } finally {
      workers.shutdownNow();
      assertThat(workers.awaitTermination(5, TimeUnit.SECONDS)).isTrue();
    }

    send(get(receipt), buyer, null)
        .andExpect(jsonPath("$.totalPrice").value(700))
        .andExpect(jsonPath("$.paidAmountKzt").value(0));
    var mismatch = new java.util.HashMap<>(input);
    mismatch.put("amountKzt", 1);
    send(post(payment), staff, mismatch).andExpect(status().isConflict());
    send(post(payment), owner, paymentInput(0, 650)).andExpect(status().isConflict());
    var correction = paymentInput(1, 650);
    send(post(payment), owner, correction).andExpect(status().isBadRequest());
    correction.put("reason", "Corrected register entry");
    clock.current = START.plusSeconds(30);
    send(
            post("/api/administration/restaurants/" + restaurant.id() + "/suspend"),
            "marketplace-admin",
            Map.of("reason", "Paused marketplace"))
        .andExpect(status().isNoContent());
    send(post(payment), owner, correction).andExpect(status().isOk());
    send(post(payment), staff, input).andExpect(jsonPath("$.amountKzt").value(0));
    send(get(payment), staff, null)
        .andExpect(jsonPath("$.totalElements").value(2))
        .andExpect(jsonPath("$.items[0].amountKzt").value(650))
        .andExpect(jsonPath("$.items[0].recordedAt").value(clock.instant().toString()))
        .andExpect(jsonPath("$.items[0].reason").value("Corrected register entry"))
        .andExpect(jsonPath("$.items[0].actor").doesNotExist())
        .andExpect(jsonPath("$.items[1].amountKzt").value(0));
    assertThat(
            jdbc.queryForList(
                "select actor from reservation_payment_events where reservation_id = ? order by revision",
                String.class,
                UUID.fromString(order)))
        .containsExactly(staff, owner);
    send(get(receipt), buyer, null)
        .andExpect(jsonPath("$.totalPrice").value(700))
        .andExpect(jsonPath("$.paidAmountKzt").value(650))
        .andExpect(jsonPath("$.reason").doesNotExist());
    send(get("/api/administration/directory/RESERVATIONS/" + order), "marketplace-admin", null)
        .andExpect(jsonPath("$.confirmed_value_kzt").value(700))
        .andExpect(jsonPath("$.paid_amount_kzt").value(650));
  }

  private static Map<String, Object> paymentInput(int revision, int amount) {
    return new java.util.HashMap<>(
        Map.of("requestId", UUID.randomUUID(), "expectedRevision", revision, "amountKzt", amount));
  }

  @Test
  void closeoutReconcilesEachPortionAndSerializesConfirmationAndCorrections() throws Exception {
    String owner = "closeout-owner";
    String staff = "closeout-staff";
    String buyer = "closeout-buyer";
    var tenant = tenant(owner);
    member(tenant, owner, staff).andExpect(status().isOk());
    String restaurant = ROOT + tenant.id();
    String day = restaurant + "/closeouts/2027-01-04";
    String id = draft(tenant, owner);
    String paid = publishAndBook(tenant, id, owner, buyer);
    String payment = restaurant + "/reservations/" + paid + "/payment";
    String cancelled =
        json(book(id, "closeout-cancelled").andExpect(status().isCreated())).path("id").asText();
    send(post("/api/reservations/" + cancelled + "/cancel"), "closeout-cancelled", null)
        .andExpect(status().isOk());
    String missed =
        json(book(id, "closeout-missed").andExpect(status().isCreated())).path("id").asText();
    book(id, "closeout-expired").andExpect(status().isCreated());
    send(
            post(restaurant + "/offers/" + id + "/stock"),
            staff,
            Map.of("adjustment", 2, "reason", "Extra portions"))
        .andExpect(status().isOk());
    String count = day + "/offers/" + id + "/reconciliation";
    var firstCount =
        new java.util.HashMap<String, Object>(
            Map.of(
                "expectedRevision",
                0,
                "remaining",
                1,
                "donated",
                1,
                "discarded",
                1,
                "other",
                0,
                "wasteGrams",
                325));
    send(put(count), staff, firstCount).andExpect(status().isConflict());
    clock.current = START;
    pickup(tenant, paid, staff, json(issue(paid, buyer)).path("code").asText())
        .andExpect(status().isOk());
    clock.current = END;
    send(post(restaurant + "/reservations/" + missed + "/no-show"), staff, null)
        .andExpect(status().isOk());
    send(get(day), "closeout-outsider", null).andExpect(status().isNotFound());
    send(put(count), staff, firstCount).andExpect(status().isOk());
    send(get(day), staff, null)
        .andExpect(jsonPath("$.timeZone").value("Asia/Almaty"))
        .andExpect(jsonPath("$.publications[0].allocated").value(3))
        .andExpect(jsonPath("$.offers[0].capacity").value(5))
        .andExpect(jsonPath("$.offers[0].bookingAvailable").value(2))
        .andExpect(jsonPath("$.offers[0].stockAdjustment").value(2))
        .andExpect(jsonPath("$.orders.cancelled").value(1))
        .andExpect(jsonPath("$.orders.expired").value(1))
        .andExpect(jsonPath("$.orders.noShow").value(1))
        .andExpect(jsonPath("$.orders.missingPayments").value(1))
        .andExpect(jsonPath("$.offers[0].gaps[1]").value("DISPOSITION_DIFFERENCE"))
        .andExpect(jsonPath("$.ready").value(false));
    send(post(day + "/confirm"), owner, Map.of("expectedRevision", 0))
        .andExpect(status().isConflict());
    var correction = new java.util.HashMap<>(firstCount);
    correction.put("expectedRevision", 1);
    correction.put("other", 1);
    correction.put("reason", "Recount");
    send(put(count), owner, correction).andExpect(status().isBadRequest());
    correction.put("otherNote", "Used for staff meal");
    send(put(count), owner, correction).andExpect(status().isOk());
    send(post(payment), staff, paymentInput(0, 650)).andExpect(status().isOk());

    send(get(day), staff, null)
        .andExpect(jsonPath("$.ready").value(true))
        .andExpect(jsonPath("$.orders.snapshotKzt").value(2800))
        .andExpect(jsonPath("$.orders.recordedKzt").value(650))
        .andExpect(jsonPath("$.offers[0].count.wasteGrams").value(325));
    assertOneConcurrentWrite(day + "/confirm", Map.of("expectedRevision", 0), owner, staff);
    send(put(count), owner, correction).andExpect(status().isConflict());
    send(post(payment), staff, paymentInput(1, 0)).andExpect(status().isConflict());
    send(post(day + "/reopen"), staff, Map.of("expectedRevision", 1, "reason", "Review"))
        .andExpect(status().isForbidden());
    send(post(day + "/reopen"), owner, Map.of("expectedRevision", 1))
        .andExpect(status().isBadRequest());
    send(post(day + "/reopen"), owner, Map.of("expectedRevision", 1, "reason", "Correct receipt"))
        .andExpect(jsonPath("$.closed").value(false));
    send(post(day + "/confirm"), owner, Map.of("expectedRevision", 2)).andExpect(status().isOk());
    send(get(day), staff, null)
        .andExpect(jsonPath("$.history.length()").value(3))
        .andExpect(jsonPath("$.history[1].reason").value("Correct receipt"))
        .andExpect(jsonPath("$.closed").value(true));
    send(
            analytics(tenant, "/operations", "2027-01-04", "2027-01-05")
                .param("locationId", tenant.location()),
            staff,
            null)
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(jsonPath("$.period.timeZone").value("Asia/Almaty"))
        .andExpect(jsonPath("$.metrics.sellThrough").value(0.2))
        .andExpect(jsonPath("$.metrics.payments.reservationSnapshotKzt").value(2800))
        .andExpect(jsonPath("$.metrics.payments.recordedRevenueKzt").value(650))
        .andExpect(jsonPath("$.metrics.payments.recorded").value(1))
        .andExpect(jsonPath("$.metrics.food.remaining").value(1))
        .andExpect(jsonPath("$.metrics.food.donated").value(1))
        .andExpect(jsonPath("$.metrics.food.discarded").value(1))
        .andExpect(jsonPath("$.metrics.food.balanced").value(1))
        .andExpect(jsonPath("$.metrics.food.wasteGrams").value(325))
        .andExpect(jsonPath("$.metrics.food.weighed").value(1))
        .andExpect(jsonPath("$.cohorts[0].pricingMode").value("STATIC"));
    send(analytics(tenant, "/operations", "2027-01-05", "2027-01-06"), staff, null)
        .andExpect(jsonPath("$.metrics.inventory.offers").value(0))
        .andExpect(jsonPath("$.metrics.sellThrough").doesNotExist())
        .andExpect(jsonPath("$.cohorts").isEmpty());
    assertThat(
            jdbc.queryForList(
                "select actor from offer_reconciliations where offer_id = ? order by revision",
                String.class,
                id))
        .containsExactly(staff, owner);
    assertThat(
            jdbc.queryForObject(
                "select actor from offer_stock_movements where offer_id = ?", String.class, id))
        .isEqualTo(staff);
  }

  @Test
  void concurrentStockAdjustmentsCannotRemoveTheSamePortionsTwice() throws Exception {
    String owner = "stock-race-owner";
    String staff = "stock-race-staff";
    var restaurant = tenant(owner);
    member(restaurant, owner, staff).andExpect(status().isOk());
    String offer = draft(restaurant, owner);
    action(restaurant, offer, "publish", owner).andExpect(status().isOk());
    String stock = ROOT + restaurant.id() + "/offers/" + offer + "/stock";
    assertOneConcurrentWrite(
        stock, Map.of("adjustment", -2, "reason", "Portions moved"), owner, staff);
    mvc.perform(get("/api/offers/" + offer)).andExpect(jsonPath("$.quantityLeft").value(1));
    assertThat(
            jdbc.queryForList(
                "select delta from offer_stock_movements where offer_id = ?", Integer.class, offer))
        .containsExactly(-2);
  }

  private void assertOneConcurrentWrite(
      String path, Map<String, Object> input, String owner, String staff) throws Exception {
    var workers = Executors.newFixedThreadPool(2);
    try {
      var first =
          workers.submit(
              () -> send(post(path), owner, input).andReturn().getResponse().getStatus());
      var second =
          workers.submit(
              () -> send(post(path), staff, input).andReturn().getResponse().getStatus());
      assertThat(List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS)))
          .containsExactlyInAnyOrder(200, 409);
    } finally {
      workers.shutdownNow();
      assertThat(workers.awaitTermination(5, TimeUnit.SECONDS)).isTrue();
    }
  }

  @Test
  void suspensionSerializesWithBooking_andPreservesAcceptedOrders() throws Exception {
    String owner = "pause-owner";
    var restaurant = tenant(owner);
    String offer = draft(restaurant, owner);
    String existing = publishAndBook(restaurant, offer, owner, "pause-existing");
    String path = "/api/administration/restaurants/" + restaurant.id();
    var workers = Executors.newFixedThreadPool(2);
    var ready = new CountDownLatch(1);
    try {
      var booking =
          workers.submit(
              () -> {
                assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
                return book(offer, "pause-racer").andReturn().getResponse().getStatus();
              });
      var suspension =
          workers.submit(
              () -> {
                assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
                return send(
                        post(path + "/suspend"), "marketplace-admin", Map.of("reason", "Review"))
                    .andReturn()
                    .getResponse()
                    .getStatus();
              });
      ready.countDown();
      assertThat(suspension.get(10, TimeUnit.SECONDS)).isEqualTo(204);
      assertThat(booking.get(10, TimeUnit.SECONDS)).isIn(201, 409);
    } finally {
      workers.shutdownNow();
      assertThat(workers.awaitTermination(5, TimeUnit.SECONDS)).isTrue();
    }
    book(offer, "pause-new").andExpect(status().isConflict());
    mvc.perform(get("/api/offers/" + offer)).andExpect(status().isNotFound());
    mvc.perform(get("/api/v2/offers").param("q", "Surplus bread"))
        .andExpect(jsonPath("$.items").isEmpty());
    clock.current = START;
    String code = json(issue(existing, "pause-existing")).path("code").asText();
    pickup(restaurant, existing, owner, code).andExpect(status().isOk());
    send(post(path + "/restore"), "marketplace-admin", null).andExpect(status().isNoContent());
    mvc.perform(get("/api/offers/" + offer)).andExpect(status().isOk());
    assertThat(
            jdbc.queryForObject(
                """
        select count(*) from administration_events
        where target_id = ? and action in ('SUSPEND', 'RESTORE')
        """,
                Integer.class,
                restaurant.id()))
        .isEqualTo(2);
  }

  @Test
  void platformAccessChecksEachRequestAndProtectsAdministrators() throws Exception {
    String actor = "access-test";
    String staff = "marketplace-admin";
    send(get("/api/v2/reservations"), actor, null).andExpect(status().isOk());
    send(get("/api/administration/overview"), actor, null).andExpect(status().isForbidden());
    send(get("/api/administration/overview"), staff, null).andExpect(status().isOk());
    String target =
        jdbc.queryForObject(
            "select cast(id as varchar) from platform_accounts where subject = ?",
            String.class,
            actor);
    String administrator =
        jdbc.queryForObject(
            "select cast(id as varchar) from platform_accounts where subject = ?",
            String.class,
            staff);
    String path = "/api/administration/users/";
    Map<String, String> reason = Map.of("reason", "Review");
    send(post(path + administrator + "/suspend"), staff, reason).andExpect(status().isConflict());
    send(post(path + target + "/suspend"), actor, reason).andExpect(status().isForbidden());
    send(post(path + target + "/suspend"), staff, Map.of("reason", " "))
        .andExpect(status().isBadRequest());
    send(post(path + target + "/suspend"), staff, reason).andExpect(status().isNoContent());
    send(get("/api/v2/reservations"), actor, null).andExpect(status().isForbidden());
    send(post(path + target + "/restore"), staff, null).andExpect(status().isNoContent());
    send(get("/api/v2/reservations"), actor, null).andExpect(status().isOk());
  }

  @Test
  void administratorReadsFilteredDirectoriesAndRecordsDisputesWithoutPickupSecrets()
      throws Exception {
    String admin = "marketplace-admin";
    var tenant = tenant("support-owner");
    String order =
        publishAndBook(tenant, draft(tenant, "support-owner"), "support-owner", "support-buyer");
    String root = "/api/administration/";
    String directory = root + "directory/";
    clock.current = START;
    String code =
        json(issue(order, "support-buyer").andExpect(status().isOk())).path("code").asText();

    send(get(directory + "RESTAURANTS/" + tenant.id()), admin, null)
        .andExpect(jsonPath("$.members[0].role").value("OWNER"))
        .andExpect(jsonPath("$.locations[0].name").value("Location"))
        .andExpect(jsonPath("$.active_reservations[0].id").value(order));
    send(
            get(directory + "RESERVATIONS")
                .param("restaurantId", tenant.id())
                .param("customerId", "support-buyer")
                .param("status", "ACTIVE")
                .param("from", BEFORE.minusSeconds(1).toString())
                .param("to", START.toString()),
            admin,
            null)
        .andExpect(jsonPath("$.items[0].id").value(order))
        .andExpect(jsonPath("$.totalElements").value(1));
    send(get(directory + "USERS").param("q", "support-buyer"), admin, null)
        .andExpect(jsonPath("$.items[0].role").value("CUSTOMER"));

    String support = root + "reservations/" + order + "/";
    Map<String, String> reason = Map.of("reason", "Pickup under review");
    send(post(support + "COMMENT"), "support-owner", reason).andExpect(status().isForbidden());
    send(post(support + "RESOLVE_DISPUTE"), admin, reason).andExpect(status().isConflict());
    send(post(support + "OPEN_DISPUTE"), admin, reason).andExpect(status().isNoContent());
    send(post(support + "OPEN_DISPUTE"), admin, reason).andExpect(status().isConflict());
    send(post(support + "COMMENT"), admin, reason).andExpect(status().isNoContent());
    send(post(support + "RESOLVE_DISPUTE"), admin, reason).andExpect(status().isNoContent());
    var response =
        send(get(directory + "RESERVATIONS/" + order), admin, null)
            .andExpect(jsonPath("$.unit_price").value(700))
            .andExpect(jsonPath("$.quantity").value(1))
            .andExpect(jsonPath("$.status").value("ACTIVE"))
            .andExpect(jsonPath("$.dispute_status").value("RESOLVED"))
            .andExpect(jsonPath("$.history.length()").value(3));
    assertThat(response.andReturn().getResponse().getContentAsString())
        .doesNotContain(code, "pickup_code", "pickup_token");

    String event =
        json(send(get(directory + "AUDIT").param("status", "OPEN_DISPUTE"), admin, null)
                .andExpect(jsonPath("$.totalElements").value(1)))
            .path("items")
            .get(0)
            .path("id")
            .asText();
    send(get(directory + "AUDIT/" + event), admin, null)
        .andExpect(jsonPath("$.target_id").value(order))
        .andExpect(jsonPath("$.correlation_id").isString());
    send(get(directory + "AUDIT/" + event), "support-owner", null)
        .andExpect(status().isForbidden());
  }

  @Test
  void applicantSeesOwnRejectionAndARejectedApplicationCannotBeApproved() throws Exception {
    String admin = "marketplace-admin";
    String applicant = "review-applicant";
    String email = applicant + "@example.invalid";
    var receipt =
        mvc.perform(
                post("/api/partner-applications")
                    .with(
                        jwt()
                            .jwt(
                                token ->
                                    token
                                        .subject(applicant)
                                        .claim("email", email)
                                        .claim("email_verified", true)))
                    .contentType("application/json")
                    .content(
                        mapper.writeValueAsString(
                            Map.of("venue", "Kitchen Review", "email", email))))
            .andExpect(status().isCreated());
    String id = json(receipt).path("id").asText();
    String command = "/api/administration/partner-applications/" + id;
    String directory = "/api/administration/directory/APPLICATIONS";
    send(get(directory).param("q", "Kitchen Review").param("status", "PENDING"), admin, null)
        .andExpect(jsonPath("$.items[0].id").value(id));
    send(get("/api/partner-applications/me"), applicant, null)
        .andExpect(jsonPath("$.status").value("PENDING"));
    send(post(command + "/reject"), admin, Map.of("reason", "Check pickup times"))
        .andExpect(status().isNoContent());
    send(get("/api/partner-applications/me"), applicant, null)
        .andExpect(jsonPath("$.status").value("REJECTED"))
        .andExpect(jsonPath("$.reason").value("Check pickup times"));
    send(get("/api/partner-applications/me"), "another-applicant", null)
        .andExpect(status().isNotFound());
    send(get(directory + "/" + id), admin, null)
        .andExpect(jsonPath("$.history[0].action").value("REJECT"));
    send(post(command + "/approve"), admin, null).andExpect(status().isConflict());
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

  @Test
  void rejectsOfferWhosePickupExceedsDeclaredSafetyDeadlineAndExposesValidOne() throws Exception {
    Tenant tenant = tenant("safety-owner");
    var unsafe = new java.util.HashMap<>(offerInput(tenant.location()));
    unsafe.put("safeUntil", END.minusSeconds(60).toString());
    send(post(ROOT + tenant.id() + "/offers"), "safety-owner", unsafe)
        .andExpect(status().isBadRequest());

    var safe = new java.util.HashMap<>(offerInput(tenant.location()));
    String deadline = END.plusSeconds(1800).toString();
    safe.put("safeUntil", deadline);
    String id =
        json(send(post(ROOT + tenant.id() + "/offers"), "safety-owner", safe)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.offer.safeUntil").value(deadline)))
            .path("offer")
            .path("id")
            .asText();
    action(tenant, id, "publish", "safety-owner").andExpect(status().isOk());
    mvc.perform(get("/api/offers/" + id))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.safeUntil").value(deadline));
  }

  @Test
  void managesOfferPricingPriorityProfilesAcrossDraftAndPriceUpdates() throws Exception {
    Tenant tenant = tenant("priority-owner");
    var body = new java.util.HashMap<>(offerInput(tenant.location()));
    body.put("pricingPriority", "WASTE_REDUCTION");
    String id =
        json(send(post(ROOT + tenant.id() + "/offers"), "priority-owner", body)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.pricingPriority").value("WASTE_REDUCTION")))
            .path("offer")
            .path("id")
            .asText();
    action(tenant, id, "publish", "priority-owner")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.pricingPriority").value("WASTE_REDUCTION"));
    send(
            post(ROOT + tenant.id() + "/offers/" + id + "/pricing"),
            "priority-owner",
            Map.of(
                "price",
                700,
                "minimumPrice",
                600,
                "reason",
                "Protect margin",
                "pricingPriority",
                "REVENUE_RECOVERY"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.pricingPriority").value("REVENUE_RECOVERY"));
  }

  @Test
  void analyticsUsesLocalBookingDatesAndConfirmedPricesForCurrentOutcomes() throws Exception {
    String owner = "analytics-owner";
    var tenant = tenant(owner);
    var firstDay = Instant.parse("2026-12-31T19:00:00Z");
    clock.current = firstDay.minusSeconds(1);
    String ranked = draft(tenant, owner);
    String missed = draft(tenant, owner);
    String outside = draft(tenant, owner);
    for (String offer : List.of(ranked, missed, outside)) {
      action(tenant, offer, "publish", owner).andExpect(status().isOk());
    }
    book(outside, "before-range").andExpect(status().isCreated());
    clock.current = firstDay;
    String fulfilled =
        json(send(
                    post("/api/reservations"),
                    "fulfilled",
                    Map.of("offerId", ranked, "quantity", 2, "expectedUnitPrice", 700))
                .andExpect(status().isCreated()))
            .path("id")
            .asText();
    String cancelled =
        json(book(ranked, "cancelled").andExpect(status().isCreated())).path("id").asText();
    send(post("/api/reservations/" + cancelled + "/cancel"), "cancelled", null)
        .andExpect(status().isOk());
    clock.current = firstDay.plus(Duration.ofDays(1));
    book(ranked, "expired").andExpect(status().isCreated());
    String noShow =
        json(book(missed, "no-show").andExpect(status().isCreated())).path("id").asText();
    clock.current = firstDay.plus(Duration.ofDays(3));
    book(outside, "at-exclusive-end").andExpect(status().isCreated());
    send(
            post(ROOT + tenant.id() + "/offers/" + ranked + "/pricing"),
            owner,
            Map.of("price", 650, "minimumPrice", 600, "reason", "New price"))
        .andExpect(status().isOk());

    clock.current = START;
    String code =
        json(issue(fulfilled, "fulfilled").andExpect(status().isOk())).path("code").asText();
    pickup(tenant, fulfilled, owner, code).andExpect(status().isOk());
    send(analytics(tenant, "/summary"), owner, null)
        .andExpect(jsonPath("$.metrics.reservationsByStatus.active").value(2))
        .andExpect(jsonPath("$.metrics.reservationsByStatus.expired").value(0))
        .andExpect(jsonPath("$.metrics.rates.pickup").value(1));

    clock.current = END;
    send(post(ROOT + tenant.id() + "/reservations/" + noShow + "/no-show"), owner, null)
        .andExpect(status().isOk());
    send(analytics(tenant, "/summary"), owner, null)
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(jsonPath("$.period.timeZone").value("Asia/Almaty"))
        .andExpect(jsonPath("$.metrics.reservations").value(4))
        .andExpect(jsonPath("$.metrics.reservationsByStatus.active").value(0))
        .andExpect(jsonPath("$.metrics.reservationsByStatus.cancelled").value(1))
        .andExpect(jsonPath("$.metrics.reservationsByStatus.pickedUp").value(1))
        .andExpect(jsonPath("$.metrics.reservationsByStatus.expired").value(1))
        .andExpect(jsonPath("$.metrics.reservationsByStatus.noShow").value(1))
        .andExpect(jsonPath("$.metrics.reservedPortions").value(5))
        .andExpect(jsonPath("$.metrics.fulfilledPortions").value(2))
        .andExpect(jsonPath("$.metrics.fulfilledGrossValueKzt").value(1400))
        .andExpect(jsonPath("$.metrics.rates.pickup").value(0.3333))
        .andExpect(jsonPath("$.metrics.rates.cancellation").value(0.25))
        .andExpect(jsonPath("$.metrics.rates.noShow").value(0.3333));
    send(analytics(tenant, "/daily"), owner, null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items.length()").value(3))
        .andExpect(jsonPath("$.items[0].date").value("2027-01-01"))
        .andExpect(jsonPath("$.items[0].metrics.fulfilledGrossValueKzt").value(1400))
        .andExpect(jsonPath("$.items[1].metrics.reservations").value(2))
        .andExpect(jsonPath("$.items[2].metrics.reservations").value(0))
        .andExpect(jsonPath("$.items[2].metrics.rates.noShow").value(0));
    send(analytics(tenant, "/offers").param("size", "1"), owner, null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(2))
        .andExpect(jsonPath("$.items.length()").value(1))
        .andExpect(jsonPath("$.items[0].offerId").value(ranked));
    send(analytics(tenant, "/offers").param("size", "1").param("page", "1"), owner, null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].offerId").value(missed))
        .andExpect(jsonPath("$.items[0].metrics.fulfilledGrossValueKzt").value(0));
    send(analytics(tenant, "/offers").param("page", "100000"), owner, null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(2))
        .andExpect(jsonPath("$.items").isEmpty());
  }

  @Test
  void analyticsScopesAllReportsToMembershipAndLocation() throws Exception {
    String owner = "report-owner";
    var tenant = tenant(owner);
    var other = tenant("other-owner");
    member(tenant, owner, "report-staff").andExpect(status().isOk());
    String empty =
        json(send(
                    post(ROOT + tenant.id() + "/locations"),
                    owner,
                    Map.of(
                        "name",
                        "A new location",
                        "district",
                        "Centre",
                        "address",
                        "Second Street",
                        "hours",
                        List.of(Map.of("dayOfWeek", 1, "opensAt", "10:00", "closesAt", "18:00"))))
                .andExpect(status().isCreated()))
            .path("id")
            .asText();
    clock.current = Instant.parse("2027-01-02T10:00:00Z");
    publishAndBook(tenant, draft(tenant, owner), owner, "local-buyer");
    publishAndBook(other, draft(other, "other-owner"), "other-owner", "other-buyer");

    for (String route : List.of("/summary", "/daily", "/offers", "/locations")) {
      mvc.perform(analytics(tenant, route)).andExpect(status().isServiceUnavailable());
      send(analytics(tenant, route), "other-owner", null)
          .andExpect(status().isNotFound())
          .andExpect(jsonPath("$.code").value("NOT_FOUND"));
      send(analytics(tenant, route), "marketplace-admin", null).andExpect(status().isNotFound());
      send(analytics(tenant, route).param("locationId", other.location()), "report-staff", null)
          .andExpect(status().isNotFound());
      send(analytics(tenant, route).param("locationId", empty), "report-staff", null)
          .andExpect(status().isOk());
    }
    send(analytics(tenant, "/summary"), "report-staff", null)
        .andExpect(jsonPath("$.metrics.reservations").value(1));
    send(analytics(tenant, "/summary").param("locationId", empty), owner, null)
        .andExpect(jsonPath("$.metrics.reservations").value(0))
        .andExpect(jsonPath("$.metrics.rates.cancellation").value(0));
    send(analytics(tenant, "/locations").param("size", "1"), owner, null)
        .andExpect(jsonPath("$.totalElements").value(2))
        .andExpect(jsonPath("$.items[0].locationId").value(empty))
        .andExpect(jsonPath("$.items[0].metrics.reservations").value(0));
    send(analytics(tenant, "/locations").param("locationId", tenant.location()), owner, null)
        .andExpect(jsonPath("$.totalElements").value(1))
        .andExpect(jsonPath("$.items[0].metrics.reservations").value(1));
  }

  @Test
  void analyticsValidatesDateRangeLocationAndPagination() throws Exception {
    var tenant = tenant("bounds-owner");
    for (var request :
        List.of(
            get(ROOT + tenant.id() + "/analytics/summary"),
            analytics(tenant, "/summary").param("locationId", "invalid"),
            analytics(tenant, "/summary", "2027-02-30", "2027-03-01"),
            analytics(tenant, "/summary", "2027-01-04", "2027-01-04"),
            analytics(tenant, "/summary", "2027-01-05", "2027-01-04"),
            analytics(tenant, "/daily", "2027-01-01", "2028-01-03"),
            analytics(tenant, "/offers").param("size", "101"),
            analytics(tenant, "/locations").param("page", "-1"))) {
      send(request, "bounds-owner", null)
          .andExpect(status().isBadRequest())
          .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }
    send(analytics(tenant, "/daily", "2027-01-01", "2028-01-02"), "bounds-owner", null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items.length()").value(366));
  }

  @Test
  void partnerListsFilterBeforePagingAndExposeEditablePricing() throws Exception {
    String owner = "filter-owner";
    var tenant = tenant(owner);
    var other = tenant("filter-other");
    String offer = draft(tenant, owner);
    String booked = publishAndBook(tenant, offer, owner, "filter-buyer");
    String reservations = ROOT + tenant.id() + "/reservations";
    String offers = ROOT + tenant.id() + "/offers";

    send(get(offers).param("locationId", tenant.location()), owner, null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].basePrice").value(700))
        .andExpect(jsonPath("$.items[0].minimumPrice").value(600))
        .andExpect(jsonPath("$.items[0].pricingMode").value("STATIC"));
    send(get(offers).param("locationId", other.location()), owner, null)
        .andExpect(status().isNotFound());
    send(get(reservations).param("locationId", other.location()), owner, null)
        .andExpect(status().isNotFound());
    send(get(reservations).param("status", "invalid"), owner, null)
        .andExpect(status().isBadRequest());
    send(
            get(reservations)
                .param("status", "ACTIVE")
                .param("locationId", tenant.location())
                .param("pickupOrder", "true")
                .param("size", "1"),
            owner,
            null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(1))
        .andExpect(jsonPath("$.items[0].id").value(booked))
        .andExpect(jsonPath("$.items[0].locationId").value(tenant.location()));
    clock.current = END;
    send(get(reservations).param("status", "ACTIVE"), owner, null)
        .andExpect(jsonPath("$.totalElements").value(0));
    send(get(reservations).param("status", "EXPIRED"), owner, null)
        .andExpect(jsonPath("$.items[0].id").value(booked))
        .andExpect(jsonPath("$.items[0].status").value("EXPIRED"));
  }

  private static MockHttpServletRequestBuilder analytics(Tenant tenant, String route) {
    return analytics(tenant, route, "2027-01-01", "2027-01-04");
  }

  private static MockHttpServletRequestBuilder analytics(
      Tenant tenant, String route, String from, String to) {
    return get(ROOT + tenant.id() + "/analytics" + route).param("from", from).param("to", to);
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

  ResultActions send(MockHttpServletRequestBuilder request, String subject, @Nullable Object data)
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

package kz.damtap.backend;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.Instant;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import kz.damtap.backend.offer.*;
import kz.damtap.backend.reservation.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.*;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest(
    properties = {
      "app.seed-demo=false",
      "app.admin-key=local-integration-test-key",
      "spring.jpa.properties.hibernate.generate_statistics=true"
    })
@ActiveProfiles("postgres")
class PostgresIntegrationIT extends ApiIntegrationTest {
  @DynamicPropertySource
  static void database(DynamicPropertyRegistry registry) {
    PostgresTestDatabase.configure(registry);
  }

  @Autowired ReservationService service;
  @Autowired PlatformTransactionManager transactionManager;
  @Autowired org.flywaydb.core.Flyway flyway;

  @Test
  void flywaySchemaValidatesAndRerunningMigrationsPreservesData() {
    seed();
    flyway.validate();
    assertThat(flyway.migrate().migrationsExecuted).isZero();
    assertThat(offers.findById("pg-test")).isPresent();
    assertThat(
            jdbc.queryForObject(
                "select count(*) from flyway_schema_history where success", Long.class))
        .isGreaterThanOrEqualTo(1);
  }

  @Test
  void databaseRejectsNegativeInventoryInvalidPricesAndBrokenForeignKeys() {
    seed();
    assertThatThrownBy(
            () -> jdbc.update("update offers set quantity_left = -1 where id = 'pg-test'"))
        .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    assertThatThrownBy(() -> jdbc.update("update offers set price = -1 where id = 'pg-test'"))
        .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    assertThatThrownBy(
            () ->
                jdbc.update(
                    "update offers set safe_until = ends_at - interval '1 minute' where id = 'pg-test'"))
        .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    assertThatThrownBy(
            () ->
                jdbc.update("update offers set pricing_priority = 'INVALID' where id = 'pg-test'"))
        .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    assertThatThrownBy(
            () ->
                jdbc.update(
                    "insert into offer_allergens(offer_id,allergen_order,allergen) values ('missing',0,'test')"))
        .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    assertThatThrownBy(
            () ->
                jdbc.update(
                    "insert into offer_price_history(id,offer_id,previous_price,new_price,previous_minimum_price,new_minimum_price,strategy,reason,recorded_at) "
                        + "values (gen_random_uuid(),'pg-test',750,700,750,701,'static','bad',now())"))
        .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    assertThatThrownBy(
            () ->
                jdbc.update(
                    "insert into reservations(id,offer_id,customer_id,quantity,unit_price,created_at,status,cancelled_at,picked_up_at) "
                        + "values (gen_random_uuid(),'pg-test','c1',1,750,now(),'CANCELLED',null,null)"))
        .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    assertThat(offers.findById("pg-test").orElseThrow().quantityLeft()).isEqualTo(3);
  }

  @Test
  void rollbackRestoresBothInventoryAndReservation() {
    seed();
    assertThatThrownBy(
            () ->
                new TransactionTemplate(transactionManager)
                    .executeWithoutResult(
                        status -> {
                          service.reserve(
                              new ReservationModels.ReservationInput("pg-test", 2),
                              "rollback-customer");
                          throw new IllegalStateException("simulate downstream failure");
                        }))
        .isInstanceOf(IllegalStateException.class);
    assertThat(reservations.count()).isZero();
    assertThat(offers.findById("pg-test").orElseThrow().quantityLeft()).isEqualTo(3);
  }

  @Autowired javax.sql.DataSource dataSource;

  @Test
  void upgradingPopulatedV1PreservesDataAndLeavesUnknownHistoryNull() {
    String schema = "migration_" + java.util.UUID.randomUUID().toString().replace("-", "");
    jdbc.execute("create schema " + schema);
    try {
      var legacy =
          org.flywaydb.core.Flyway.configure()
              .dataSource(dataSource)
              .schemas(schema)
              .defaultSchema(schema)
              .locations("classpath:db/migration/postgresql")
              .configuration(java.util.Map.of("flyway.postgresql.transactional.lock", "false"))
              .target("1")
              .load();
      legacy.migrate();
      jdbc.execute(
          "insert into "
              + schema
              + ".offers(id,title,venue,category,district,address,image,distance_km,price,old_price,ends_at,pickup_starts_at,pickup_instructions,quantity_left,created_at) "
              + "values ('legacy','Title','Venue','ready','District','Address','/images/test.webp',1,750,1500,now()+interval '1 hour',now(),'Pickup',3,now())");
      jdbc.execute(
          "insert into "
              + schema
              + ".reservations(id,offer_id,quantity,unit_price,created_at)"
              + " values (gen_random_uuid(),'legacy',1,750,now())");
      jdbc.execute(
          "insert into "
              + schema
              + ".partner_applications(id,venue,email,created_at,applicant_id)"
              + " values (gen_random_uuid(),'Venue','migration@example.invalid',now(),'migration-applicant')");
      jdbc.execute(
          "insert into "
              + schema
              + ".reservations(id,offer_id,quantity,unit_price,created_at,customer_id)"
              + " values (gen_random_uuid(),'legacy',1,750,now(),'migration-buyer')");
      var upgraded =
          org.flywaydb.core.Flyway.configure()
              .dataSource(dataSource)
              .schemas(schema)
              .defaultSchema(schema)
              .locations("classpath:db/migration/postgresql")
              .configuration(java.util.Map.of("flyway.postgresql.transactional.lock", "false"))
              .load();
      assertThat(upgraded.migrate().migrationsExecuted).isEqualTo(17);
      upgraded.validate();
      assertThat(
              jdbc.queryForObject(
                  "select count(*) from " + schema + ".offer_photos", Integer.class))
          .isZero();

      assertThat(
              jdbc.queryForList(
                  "select subject from " + schema + ".platform_accounts where not suspended",
                  String.class))
          .containsExactlyInAnyOrder("migration-applicant", "migration-buyer");
      assertThat(
              jdbc.queryForList(
                  "select event_type from " + schema + ".customer_outbox", String.class))
          .containsExactlyInAnyOrder("PICKUP_REMINDER", "EXPIRED");
      assertThat(
              jdbc.queryForList(
                  "select distinct r.customer_id from "
                      + schema
                      + ".customer_outbox e join "
                      + schema
                      + ".reservations r on r.id = e.reservation_id",
                  String.class))
          .containsExactly("migration-buyer");
      assertThat(
              jdbc.queryForObject(
                  "select count(*) from " + schema + ".administration_events", Integer.class))
          .isZero();
      assertThat(
              jdbc.queryForObject(
                  "select paid_amount_kzt from "
                      + schema
                      + ".reservations where customer_id is null",
                  Integer.class))
          .isNull();
      assertThat(
              jdbc.queryForObject(
                  "select idempotency_key from "
                      + schema
                      + ".reservations where customer_id is null",
                  String.class))
          .isNull();
      assertThat(
              jdbc.queryForObject(
                  "select expected_unit_price from "
                      + schema
                      + ".reservations where customer_id is null",
                  Integer.class))
          .isNull();
      assertThat(
              jdbc.queryForObject(
                  "select unit_price from " + schema + ".reservations where customer_id is null",
                  Integer.class))
          .isEqualTo(750);
      assertThat(
              jdbc.queryForObject(
                  "select latitude from " + schema + ".offers where id='legacy'", Double.class))
          .isNull();
      assertThat(
              jdbc.queryForObject(
                  "select longitude from " + schema + ".offers where id='legacy'", Double.class))
          .isNull();
      assertThat(
              jdbc.queryForObject(
                  "select price from " + schema + ".offers where id='legacy'", Integer.class))
          .isEqualTo(750);
      assertThat(
              jdbc.queryForObject(
                  "select allocated_portions from " + schema + ".offers", Integer.class))
          .isNull();
      assertThat(
              jdbc.queryForObject(
                  "select initial_marketplace_price from " + schema + ".offers where id='legacy'",
                  Integer.class))
          .isNull();
    } finally {
      jdbc.execute("drop schema " + schema + " cascade");
    }
  }

  @Test
  void distinctCustomersCannotOversellLimitedInventory() throws Exception {
    seed();
    var pool = java.util.concurrent.Executors.newFixedThreadPool(12);
    var start = new java.util.concurrent.CountDownLatch(1);
    var attempts = new java.util.ArrayList<java.util.concurrent.Future<Integer>>();
    try {
      for (int i = 0; i < 12; i++) {
        String customer = "concurrent-customer-" + i;
        attempts.add(
            pool.submit(
                () -> {
                  if (!start.await(5, java.util.concurrent.TimeUnit.SECONDS))
                    throw new IllegalStateException("start timeout");
                  try {
                    service.reserve(new ReservationModels.ReservationInput("pg-test", 1), customer);
                    return 201;
                  } catch (org.springframework.web.server.ResponseStatusException failure) {
                    return failure.getStatusCode().value();
                  }
                }));
      }
      start.countDown();
      var results = new java.util.ArrayList<Integer>();
      for (var attempt : attempts)
        results.add(attempt.get(15, java.util.concurrent.TimeUnit.SECONDS));
      assertThat(results).filteredOn(code -> code == 201).hasSize(3);
      assertThat(results).filteredOn(code -> code == 409).hasSize(9);
      assertThat(reservations.count()).isEqualTo(3);
      assertThat(offers.findById("pg-test").orElseThrow().quantityLeft()).isZero();
    } finally {
      pool.shutdownNow();
    }
  }

  @Test
  void concurrentDeliveryOfTheSameKeyReturnsOneReservation() throws Exception {
    String offer = createOffer("Осталась одна порция", "ready", 750, 1);
    var pool = Executors.newFixedThreadPool(2);
    var start = new CountDownLatch(1);
    try {
      java.util.concurrent.Callable<String> request =
          () -> {
            assertThat(start.await(5, TimeUnit.SECONDS)).isTrue();
            return reserve(offer, 1, 750, "same-request", "same-customer")
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getHeader("Location");
          };
      var first = pool.submit(request);
      var second = pool.submit(request);
      start.countDown();
      assertThat(first.get(15, TimeUnit.SECONDS))
          .isNotBlank()
          .isEqualTo(second.get(15, TimeUnit.SECONDS));
      assertThat(reservations.count()).isEqualTo(1);
      assertThat(offers.findById(offer).orElseThrow().quantityLeft()).isZero();
    } finally {
      pool.shutdownNow();
      assertThat(pool.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
    }
  }

  @Test
  void conflictAcrossDifferentOfferLocksRollsBackTheLosingWrite() throws Exception {
    seed();
    String secondOffer = createOffer("Вторая витрина", "ready", 750, 3);
    var inserted = new CountDownLatch(1);
    var commit = new CountDownLatch(1);
    var pool = Executors.newFixedThreadPool(2);
    try {
      var winner =
          pool.submit(
              () ->
                  new TransactionTemplate(transactionManager)
                      .executeWithoutResult(
                          status -> {
                            jdbc.update(
                                """
                insert into reservations
                    (id, offer_id, customer_id, quantity, unit_price, created_at, idempotency_key)
                values (gen_random_uuid(), 'pg-test', 'buyer', 1, 750, now(), 'contested-key')
                """);
                            jdbc.update("update offers set quantity_left = 2 where id = 'pg-test'");
                            inserted.countDown();
                            awaitCommit(commit);
                          }));
      assertThat(inserted.await(5, TimeUnit.SECONDS)).isTrue();

      var loser = pool.submit(() -> reserve(secondOffer, 1, null, "contested-key", "buyer"));
      assertThat(awaitReservationInsert()).isTrue();
      commit.countDown();
      winner.get(10, TimeUnit.SECONDS);
      loser
          .get(10, TimeUnit.SECONDS)
          .andExpect(status().isConflict())
          .andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
      assertThat(reservations.count()).isEqualTo(1);
      assertThat(offers.findById(secondOffer).orElseThrow().quantityLeft()).isEqualTo(3);
    } finally {
      commit.countDown();
      pool.shutdownNow();
      assertThat(pool.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
    }
  }

  private void awaitCommit(CountDownLatch commit) {
    try {
      assertThat(commit.await(10, TimeUnit.SECONDS)).isTrue();
    } catch (InterruptedException interrupted) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException(
          "Interrupted while holding the fixture transaction", interrupted);
    }
  }

  private boolean awaitReservationInsert() throws InterruptedException {
    long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(4);
    do {
      Boolean waiting =
          jdbc.queryForObject(
              """
          select exists (
             select 1 from pg_stat_activity
             where datname = current_database() and wait_event_type = 'Lock'
                 and wait_event = 'transactionid' and query like 'insert into reservations%'
          )
          """,
              Boolean.class);
      if (Boolean.TRUE.equals(waiting)) return true;
      Thread.sleep(25);
    } while (System.nanoTime() < deadline);
    return false;
  }

  @Test
  void concurrentCancellationsRestoreStockExactlyOnce() throws Exception {
    seed();
    var created =
        service.reserve(new ReservationModels.ReservationInput("pg-test", 2), "cancel-customer");
    java.util.UUID reservationId = java.util.UUID.fromString(created.id());
    var pool = java.util.concurrent.Executors.newFixedThreadPool(2);
    var start = new java.util.concurrent.CountDownLatch(1);
    var attempts = new java.util.ArrayList<java.util.concurrent.Future<Integer>>();
    try {
      for (int i = 0; i < 2; i++) {
        attempts.add(
            pool.submit(
                () -> {
                  if (!start.await(5, java.util.concurrent.TimeUnit.SECONDS))
                    throw new IllegalStateException("start timeout");
                  try {
                    service.cancel(reservationId, "cancel-customer");
                    return 200;
                  } catch (org.springframework.web.server.ResponseStatusException failure) {
                    return failure.getStatusCode().value();
                  }
                }));
      }
      start.countDown();
      var results = new java.util.ArrayList<Integer>();
      for (var attempt : attempts)
        results.add(attempt.get(15, java.util.concurrent.TimeUnit.SECONDS));
      assertThat(results).containsExactlyInAnyOrder(200, 409);
      assertThat(offers.findById("pg-test").orElseThrow().quantityLeft()).isEqualTo(3);
    } finally {
      pool.shutdownNow();
    }
  }

  private void seed() {
    Instant now = Instant.now();
    offers.saveAndFlush(
        new Offer(
            "pg-test",
            new OfferModels.OfferInput(
                "Test",
                "Venue",
                "ready",
                "District",
                "Address",
                "/images/food/chocolate-croissant.webp",
                0.1,
                750,
                1500,
                now.plusSeconds(3600),
                now,
                "Pickup",
                3,
                List.of()),
            now));
  }
}

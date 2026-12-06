package kz.damtap.backend;

import java.util.List;
import java.time.Instant;
import kz.damtap.backend.offer.*;
import kz.damtap.backend.reservation.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.*;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest(properties = {"app.seed-demo=false", "app.admin-key=local-integration-test-key",
        "spring.jpa.properties.hibernate.generate_statistics=true"})
@ActiveProfiles("postgres")
class PostgresIntegrationIT extends ApiIntegrationTest {
    @DynamicPropertySource static void database(DynamicPropertyRegistry registry) { PostgresTestDatabase.configure(registry); }
    @Autowired ReservationService service;
    @Autowired PlatformTransactionManager transactionManager;
    @Autowired org.flywaydb.core.Flyway flyway;

    @Test void flywaySchemaValidatesAndRerunningMigrationsPreservesData() {
        seed();
        flyway.validate();
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        assertThat(offers.findById("pg-test")).isPresent();
        assertThat(jdbc.queryForObject("select count(*) from flyway_schema_history where success", Long.class)).isGreaterThanOrEqualTo(1);
    }

    @Test void databaseRejectsNegativeInventoryInvalidPricesAndBrokenForeignKeys() {
        seed();
        assertThatThrownBy(() -> jdbc.update("update offers set quantity_left = -1 where id = 'pg-test'"))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("update offers set price = -1 where id = 'pg-test'"))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("insert into offer_allergens(offer_id,allergen_order,allergen) values ('missing',0,'test')"))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThat(offers.findById("pg-test").orElseThrow().quantityLeft()).isEqualTo(3);
    }

    @Test void rollbackRestoresBothInventoryAndReservation() {
        seed();
        assertThatThrownBy(() -> new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            service.reserve(new ReservationModels.ReservationInput("pg-test", 2), "rollback-customer");
            throw new IllegalStateException("simulate downstream failure");
        })).isInstanceOf(IllegalStateException.class);
        assertThat(reservations.count()).isZero();
        assertThat(offers.findById("pg-test").orElseThrow().quantityLeft()).isEqualTo(3);
    }

    private void seed() {
        Instant now = Instant.now();
        offers.saveAndFlush(new Offer("pg-test", new OfferModels.OfferInput("Test", "Venue", "ready", "District",
                "Address", "/images/food/chocolate-croissant.webp", 0.1, 750, 1500,
                now.plusSeconds(3600), now, "Pickup", 3, List.of()), now));
    }
}

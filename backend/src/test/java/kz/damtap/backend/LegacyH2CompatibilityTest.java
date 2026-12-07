package kz.damtap.backend;

import static org.assertj.core.api.Assertions.*;

import java.nio.file.Path;
import java.time.Instant;
import kz.damtap.backend.offer.OfferService;
import kz.damtap.backend.reservation.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

class LegacyH2CompatibilityTest {
  @TempDir Path directory;

  @Test
  void existingFileDatabaseKeepsStockPricesAndUnknownHistoryDuringDevUpgrade() {
    String url = "jdbc:h2:file:" + directory.resolve("legacy") + ";DB_CLOSE_ON_EXIT=FALSE";
    var jdbc = new JdbcTemplate(new DriverManagerDataSource(url, "sa", ""));
    // Fixture of the pre-refactor offers table, deliberately without V2 metadata columns.
    jdbc.execute(
        "create table offers(id varchar(36) primary key,title varchar(160) not null,venue varchar(120) not null,"
            + "category varchar(20) not null,district varchar(100) not null,address varchar(240) not null,image varchar(255) not null,"
            + "distance_km double precision,price integer,old_price integer,ends_at timestamp with time zone not null,"
            + "pickup_starts_at timestamp with time zone not null,pickup_instructions varchar(1000) not null,"
            + "quantity_left integer,created_at timestamp with time zone not null)");
    jdbc.update(
        "insert into offers values('legacy','Title','Venue','ready','District','Address','/images/test.webp',1,750,1500,?,?, 'Pickup',3,?)",
        java.sql.Timestamp.from(Instant.now().plusSeconds(3600)),
        java.sql.Timestamp.from(Instant.now()),
        java.sql.Timestamp.from(Instant.now()));
    try (var context =
        new SpringApplicationBuilder(DamTapApplication.class)
            .profiles("dev")
            .run(
                "--server.port=0",
                "--spring.datasource.url=" + url,
                "--spring.datasource.username=sa",
                "--spring.datasource.password=",
                "--app.seed-demo=false",
                "--app.admin-key=",
                "--app.customer-jwt-issuer=",
                "--app.customer-jwt-audience=")) {
      var offers = context.getBean(OfferService.class);
      assertThat(offers.offer("legacy").price()).isEqualTo(750);
      assertThat(offers.offer("legacy").quantityLeft()).isEqualTo(3);
      assertThat(
              jdbc.queryForObject(
                  "select initial_marketplace_price from offers where id='legacy'", Integer.class))
          .isNull();
      var receipt =
          context
              .getBean(ReservationService.class)
              .reserve(new ReservationModels.ReservationInput("legacy", 1), "fixture-customer");
      assertThat(receipt.unitPrice()).isEqualTo(750);
      assertThat(offers.offer("legacy").quantityLeft()).isEqualTo(2);
    }
  }
}

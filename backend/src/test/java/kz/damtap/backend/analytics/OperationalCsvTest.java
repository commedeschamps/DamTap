package kz.damtap.backend.analytics;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import kz.damtap.backend.analytics.AnalyticsModels.PeriodView;
import kz.damtap.backend.analytics.OperationalAnalytics.Food;
import kz.damtap.backend.analytics.OperationalAnalytics.Inventory;
import kz.damtap.backend.analytics.OperationalAnalytics.Numbers;
import kz.damtap.backend.analytics.OperationalAnalytics.Report;
import kz.damtap.backend.analytics.OperationalAnalytics.Segment;
import org.junit.jupiter.api.Test;

class OperationalCsvTest {
  private static final LocalDate FROM = LocalDate.of(2027, 1, 4);
  private static final LocalDate TO = LocalDate.of(2027, 1, 5);

  @Test
  void formatsCombinedAndCohortRowsWithCrlfAndNullableFields() {
    var locationId = UUID.fromString("11111111-2222-3333-4444-555555555555");
    var period = new PeriodView(FROM, TO, "Asia/Almaty", locationId);
    var dynamic =
        new Segment(
            "DYNAMIC",
            new Numbers(
                new Inventory(2, 2, 10, 6, 6),
                new OperationalAnalytics.Payments(3600, 3500, 4, 4),
                new Food(2, 2, 4, 1, 3, 0, 650, 2, 2)));
    var emptyStatic =
        new Segment(
            "STATIC",
            new Numbers(
                new Inventory(1, 0, 0, 0, 0),
                new OperationalAnalytics.Payments(0, 0, 0, 0),
                new Food(0, 0, 0, 0, 0, 0, 0, 0, 0)));

    String csv = OperationalCsv.format(Report.of(period, List.of(dynamic, emptyStatic)));
    String[] lines = csv.split("\r\n", -1);

    assertThat(lines).hasSize(5);
    assertThat(lines[0])
        .isEqualTo(
            "from,to,time_zone,location_id,cohort,offers,capacity_known,net_capacity,fulfilled,"
                + "fulfilled_with_capacity,sell_through,reservation_snapshot_kzt,"
                + "recorded_revenue_kzt,picked_up,payments_recorded,counted,balanced,remaining,"
                + "donated,discarded,other,waste_grams,offers_with_discard,weighed");
    assertThat(lines[1])
        .isEqualTo(
            "2027-01-04,2027-01-05,Asia/Almaty,11111111-2222-3333-4444-555555555555,"
                + "ALL,3,2,10,6,6,0.6000,3600,3500,4,4,2,2,4,1,3,0,650,2,2");
    assertThat(lines[2])
        .isEqualTo(
            "2027-01-04,2027-01-05,Asia/Almaty,11111111-2222-3333-4444-555555555555,"
                + "DYNAMIC,2,2,10,6,6,0.6000,3600,3500,4,4,2,2,4,1,3,0,650,2,2");
    assertThat(lines[3])
        .isEqualTo(
            "2027-01-04,2027-01-05,Asia/Almaty,11111111-2222-3333-4444-555555555555,"
                + "STATIC,1,0,0,0,0,,0,0,0,0,0,0,0,0,0,0,0,0,0");
    assertThat(lines[4]).isEmpty();

    var globalPeriod = new PeriodView(FROM, TO, "Asia/Almaty", null);
    String globalCsv = OperationalCsv.format(Report.of(globalPeriod, List.of()));
    assertThat(globalCsv)
        .contains("2027-01-04,2027-01-05,Asia/Almaty,,ALL,0,0,0,0,0,,0,0,0,0,0,0,0,0,0,0,0,0,0");
    assertThat(OperationalCsv.attachment(globalPeriod).toString())
        .isEqualTo("attachment; filename=\"damtap-operations-2027-01-04-to-2027-01-05.csv\"");
  }

  @Test
  void escapesRfc4180AndNeutralizesSpreadsheetFormulas() {
    assertThat(OperationalCsv.cell(null)).isEmpty();
    assertThat(OperationalCsv.cell("")).isEmpty();
    assertThat(OperationalCsv.cell("STATIC")).isEqualTo("STATIC");
    assertThat(OperationalCsv.cell("a,b")).isEqualTo("\"a,b\"");
    assertThat(OperationalCsv.cell("a\"b")).isEqualTo("\"a\"\"b\"");
    assertThat(OperationalCsv.cell("a\nb")).isEqualTo("\"a\nb\"");
    assertThat(OperationalCsv.cell("=cmd()")).isEqualTo("'=cmd()");
    assertThat(OperationalCsv.cell("+1")).isEqualTo("'+1");
    assertThat(OperationalCsv.cell("-1")).isEqualTo("'-1");
    assertThat(OperationalCsv.cell("@sum(A1)")).isEqualTo("'@sum(A1)");
    assertThat(OperationalCsv.cell("\tval")).isEqualTo("'\tval");
    assertThat(OperationalCsv.cell("\rval")).isEqualTo("\"'\rval\"");
  }
}

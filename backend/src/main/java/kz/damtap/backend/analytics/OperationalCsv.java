package kz.damtap.backend.analytics;

import java.nio.charset.StandardCharsets;
import kz.damtap.backend.analytics.AnalyticsModels.PeriodView;
import kz.damtap.backend.analytics.OperationalAnalytics.Metrics;
import kz.damtap.backend.analytics.OperationalAnalytics.Report;
import kz.damtap.backend.analytics.OperationalAnalytics.SegmentView;
import org.springframework.http.ContentDisposition;
import org.springframework.http.MediaType;
import org.springframework.lang.Nullable;

final class OperationalCsv {
  static final MediaType TEXT_CSV = new MediaType("text", "csv", StandardCharsets.UTF_8);

  private static final String LINE_END = "\r\n";
  private static final String HEADER =
      "from,to,time_zone,location_id,cohort,offers,capacity_known,net_capacity,fulfilled,"
          + "fulfilled_with_capacity,sell_through,reservation_snapshot_kzt,recorded_revenue_kzt,"
          + "picked_up,payments_recorded,counted,balanced,remaining,donated,discarded,other,"
          + "waste_grams,offers_with_discard,weighed";

  private OperationalCsv() {}

  static ContentDisposition attachment(PeriodView period) {
    return ContentDisposition.attachment()
        .filename("damtap-operations-" + period.from() + "-to-" + period.to() + ".csv")
        .build();
  }

  static String format(Report report) {
    var out = new StringBuilder();
    out.append(HEADER).append(LINE_END);
    appendRow(out, report.period(), "ALL", report.metrics());
    for (SegmentView segment : report.cohorts()) {
      appendRow(out, report.period(), segment.pricingMode(), segment.metrics());
    }
    return out.toString();
  }

  private static void appendRow(
      StringBuilder out, PeriodView period, String cohort, Metrics metrics) {
    var inv = metrics.inventory();
    var pay = metrics.payments();
    var food = metrics.food();
    var sellThrough = metrics.sellThrough();
    var locationId = period.locationId();
    out.append(cell(period.from().toString()))
        .append(',')
        .append(cell(period.to().toString()))
        .append(',')
        .append(cell(period.timeZone()))
        .append(',')
        .append(cell(locationId == null ? "" : locationId.toString()))
        .append(',')
        .append(cell(cohort))
        .append(',')
        .append(inv.offers())
        .append(',')
        .append(inv.capacityKnown())
        .append(',')
        .append(inv.netCapacity())
        .append(',')
        .append(inv.fulfilled())
        .append(',')
        .append(inv.fulfilledWithCapacity())
        .append(',')
        .append(cell(sellThrough == null ? "" : sellThrough.toPlainString()))
        .append(',')
        .append(pay.reservationSnapshotKzt())
        .append(',')
        .append(pay.recordedRevenueKzt())
        .append(',')
        .append(pay.pickedUp())
        .append(',')
        .append(pay.recorded())
        .append(',')
        .append(food.counted())
        .append(',')
        .append(food.balanced())
        .append(',')
        .append(food.remaining())
        .append(',')
        .append(food.donated())
        .append(',')
        .append(food.discarded())
        .append(',')
        .append(food.other())
        .append(',')
        .append(food.wasteGrams())
        .append(',')
        .append(food.offersWithDiscard())
        .append(',')
        .append(food.weighed())
        .append(LINE_END);
  }

  static String cell(@Nullable String raw) {
    if (raw == null || raw.isEmpty()) {
      return "";
    }
    char first = raw.charAt(0);
    String safe =
        (first == '='
                || first == '+'
                || first == '-'
                || first == '@'
                || first == '\t'
                || first == '\r')
            ? "'" + raw
            : raw;
    if (safe.indexOf(',') >= 0
        || safe.indexOf('"') >= 0
        || safe.indexOf('\r') >= 0
        || safe.indexOf('\n') >= 0) {
      return '"' + safe.replace("\"", "\"\"") + '"';
    }
    return safe;
  }
}

package kz.damtap.backend.analytics;

import static kz.damtap.backend.security.CustomerSecurity.requireSubject;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import kz.damtap.backend.analytics.AnalyticsModels.*;
import kz.damtap.backend.shared.PageResponse;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@Validated
@RequestMapping("/api/partner/restaurants/{restaurant}/analytics")
@io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "customerBearer")
class AnalyticsController {
  private final AnalyticsService service;

  AnalyticsController(AnalyticsService service) {
    this.service = service;
  }

  @GetMapping("/summary")
  ResponseEntity<SummaryView> summary(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @ModelAttribute @ParameterObject PeriodInput period) {
    return privateResponse(service.summary(restaurant, requireSubject(jwt), period));
  }

  @GetMapping("/operations")
  ResponseEntity<OperationalAnalytics.Report> operations(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @ModelAttribute @ParameterObject PeriodInput period) {
    return privateResponse(service.operations(restaurant, requireSubject(jwt), period));
  }

  @GetMapping(value = "/operations/export", produces = "text/csv; charset=UTF-8")
  ResponseEntity<String> exportOperations(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @ModelAttribute @ParameterObject PeriodInput period) {
    var report = service.operations(restaurant, requireSubject(jwt), period);
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .contentType(OperationalCsv.TEXT_CSV)
        .header(
            HttpHeaders.CONTENT_DISPOSITION, OperationalCsv.attachment(report.period()).toString())
        .body(OperationalCsv.format(report));
  }

  @GetMapping("/daily")
  ResponseEntity<DailyView> daily(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @ModelAttribute @ParameterObject PeriodInput period) {
    return privateResponse(service.daily(restaurant, requireSubject(jwt), period));
  }

  @GetMapping("/offers")
  ResponseEntity<PageResponse<RankedOfferView>> offers(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @ModelAttribute @ParameterObject PeriodInput period,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return privateResponse(service.offers(restaurant, requireSubject(jwt), period, page, size));
  }

  @GetMapping("/locations")
  ResponseEntity<PageResponse<LocationBreakdownView>> locations(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @Valid @ModelAttribute @ParameterObject PeriodInput period,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return privateResponse(service.locations(restaurant, requireSubject(jwt), period, page, size));
  }

  private static <T> ResponseEntity<T> privateResponse(T body) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
  }
}

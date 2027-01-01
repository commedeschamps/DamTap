package kz.damtap.backend.partner;

import static kz.damtap.backend.security.CustomerSecurity.requireToken;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import java.util.UUID;
import kz.damtap.backend.partner.PartnerModels.*;
import kz.damtap.backend.restaurant.RestaurantModels.RestaurantView;
import kz.damtap.backend.security.AdminAccess;
import kz.damtap.backend.shared.PageResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@Validated
class PartnerController {
  private final PartnerApplicationService service;
  private final AdminAccess admin;

  PartnerController(PartnerApplicationService service, AdminAccess admin) {
    this.service = service;
    this.admin = admin;
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "customerBearer")
  @PostMapping("/partner-applications")
  ResponseEntity<PartnerReceipt> apply(
      @Valid @RequestBody PartnerInput input, @AuthenticationPrincipal @Nullable Jwt customer) {
    var token = requireToken(customer);
    return ResponseEntity.status(201)
        .body(
            service.apply(
                input,
                token.getSubject(),
                token.getClaimAsString("email"),
                Boolean.TRUE.equals(token.getClaim("email_verified"))));
  }

  @GetMapping("/partner-applications/me")
  ResponseEntity<PartnerApplicationService.ApplicantStatus> applicationStatus(
      @AuthenticationPrincipal @Nullable Jwt customer) {
    return ResponseEntity.of(service.status(requireToken(customer).getSubject()));
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "adminKey")
  @PostMapping("/admin/partner-applications/{id}/approve")
  RestaurantView approve(
      @PathVariable UUID id,
      @RequestHeader(value = "X-Admin-Key", required = false) @Nullable String key) {
    return service.approveLegacy(id, key);
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "customerBearer")
  @PostMapping("/administration/partner-applications/{id}/approve")
  RestaurantView approveAsAdministrator(
      @PathVariable UUID id, @AuthenticationPrincipal @Nullable Jwt administrator) {
    return service.approve(id, requireToken(administrator).getSubject());
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "customerBearer")
  @GetMapping("/administration/partner-applications")
  PageResponse<PartnerView> applicationsForAdministrator(
      @AuthenticationPrincipal @Nullable Jwt administrator,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    admin.requireSubject(requireToken(administrator).getSubject());
    return service.page(page, size);
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "adminKey")
  @GetMapping("/admin/partner-applications")
  List<PartnerView> partnerApplications(
      @RequestHeader(value = "X-Admin-Key", required = false) @Nullable String key) {
    admin.require(key);
    return service.partnerApplications();
  }

  @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "adminKey")
  @GetMapping("/admin/v2/partner-applications")
  kz.damtap.backend.shared.PageResponse<PartnerView> page(
      @RequestHeader(value = "X-Admin-Key", required = false) @Nullable String key,
      @RequestParam(defaultValue = "0")
          @jakarta.validation.constraints.Min(0)
          @jakarta.validation.constraints.Max(100000)
          int page,
      @RequestParam(defaultValue = "20")
          @jakarta.validation.constraints.Min(1)
          @jakarta.validation.constraints.Max(100)
          int size) {
    admin.require(key);
    return service.page(page, size);
  }
}

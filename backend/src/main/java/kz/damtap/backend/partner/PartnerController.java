package kz.damtap.backend.partner;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import kz.damtap.backend.partner.PartnerModels.*;
import kz.damtap.backend.security.AdminAccess;
@RestController
@RequestMapping("/api")
@Validated
class PartnerController {
    private final PartnerApplicationService service;
    private final AdminAccess admin;
    PartnerController(PartnerApplicationService service, AdminAccess admin) { this.service=service; this.admin=admin; }
    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "customerBearer")
    @PostMapping("/partner-applications")
    ResponseEntity<PartnerReceipt> apply(@Valid @RequestBody PartnerInput input, @AuthenticationPrincipal Jwt customer) {
        return ResponseEntity.status(201).body(service.apply(input, customer.getSubject(), customer.getClaimAsString("email"),
                Boolean.TRUE.equals(customer.getClaim("email_verified"))));
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "adminKey")
    @GetMapping("/admin/partner-applications")
    List<PartnerView> partnerApplications(@RequestHeader(value = "X-Admin-Key", required = false) String key) {
        admin.require(key);
        return service.partnerApplications();
    }
    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "adminKey")
    @GetMapping("/admin/v2/partner-applications")
    kz.damtap.backend.shared.PageResponse<PartnerView> page(
            @RequestHeader(value = "X-Admin-Key", required = false) String key,
            @RequestParam(defaultValue = "0") @jakarta.validation.constraints.Min(0) @jakarta.validation.constraints.Max(100000) int page,
            @RequestParam(defaultValue = "20") @jakarta.validation.constraints.Min(1) @jakarta.validation.constraints.Max(100) int size) {
        admin.require(key);
        return service.page(page, size);
    }
}

package kz.damtap.backend.reservation;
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

import kz.damtap.backend.reservation.ReservationModels.*;
@io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "customerBearer")
@RestController
@RequestMapping("/api")
@Validated
class ReservationController {
    private final ReservationService service;
    ReservationController(ReservationService service) { this.service=service; }
    @PostMapping("/reservations")
    ResponseEntity<ReservationView> reserve(@Valid @RequestBody ReservationInput input, @AuthenticationPrincipal Jwt customer) {
        ReservationView result = service.reserve(input, customer.getSubject());
        return ResponseEntity.created(URI.create("/api/reservations/" + result.id())).body(result);
    }

    @GetMapping("/reservations/{id}")
    ReservationView reservation(@PathVariable UUID id, @AuthenticationPrincipal Jwt customer) {
        return service.reservation(id, customer.getSubject());
    }

}

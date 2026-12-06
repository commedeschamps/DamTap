package kz.damtap.backend.partner;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;

public final class PartnerModels {
    private PartnerModels() {}
    public record PartnerInput(
            @NotBlank @Size(max = 100) String venue,
            @NotBlank @Email @Size(max = 254) String email
    ) {}

    // Public acknowledgement deliberately contains no contact details.
    public record PartnerReceipt(String id, Instant createdAt) {}

    public record PartnerView(String id, String venue, String email, Instant createdAt) {
        static PartnerView from(PartnerApplication application) {
            return new PartnerView(application.id().toString(), application.venue(),
                    application.email(), application.createdAt());
        }
    }
}

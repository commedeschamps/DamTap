package kz.damtap.backend.partner;
import java.time.Clock;
import java.time.Instant;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static kz.damtap.backend.shared.BusinessErrors.*;
import kz.damtap.backend.partner.PartnerModels.*;
@Service
@Transactional(readOnly = true)
public class PartnerApplicationService {
    private final PartnerApplicationRepository partners;
    private final Clock clock;
    public PartnerApplicationService(PartnerApplicationRepository partners, Clock clock) { this.partners=partners; this.clock=clock; }
    @Transactional
    public PartnerReceipt apply(PartnerInput input, String applicantId, String verifiedEmail, boolean emailVerified) {
        requireCustomer(applicantId);
        String email = input.email().strip().toLowerCase(Locale.ROOT);
        if (!emailVerified || verifiedEmail == null || !email.equals(verifiedEmail.strip().toLowerCase(Locale.ROOT))) {
            throw error(HttpStatus.FORBIDDEN, "Используйте подтверждённый email своего аккаунта.");
        }
        var owned = partners.findFirstByApplicantId(applicantId);
        if (owned.isPresent()) {
            PartnerApplication application = owned.get();
            return new PartnerReceipt(application.id().toString(), application.createdAt());
        }
        if (partners.findFirstByEmailIgnoreCaseOrderByCreatedAtAsc(email).isPresent()) {
            throw error(HttpStatus.CONFLICT, "Заявка с этим адресом уже зарегистрирована.");
        }
        PartnerApplication application = partners.saveAndFlush(new PartnerApplication(input, clock.instant(), applicantId));
        return new PartnerReceipt(application.id().toString(), application.createdAt());
    }

    public List<PartnerView> partnerApplications() {
        return partners.findAllByOrderByCreatedAtDesc().stream().map(PartnerView::from).toList();
    }

}

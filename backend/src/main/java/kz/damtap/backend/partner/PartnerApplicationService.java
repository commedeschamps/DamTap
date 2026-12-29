package kz.damtap.backend.partner;

import static kz.damtap.backend.shared.BusinessErrors.*;

import java.time.Clock;
import java.util.*;
import kz.damtap.backend.partner.PartnerModels.*;
import kz.damtap.backend.restaurant.RestaurantModels.RestaurantView;
import kz.damtap.backend.restaurant.RestaurantService;
import kz.damtap.backend.shared.AdministrationAccess;
import kz.damtap.backend.shared.audit.AuditLog;
import org.springframework.http.HttpStatus;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class PartnerApplicationService {
  private final PartnerApplicationRepository partners;
  private final Clock clock;
  private final RestaurantService restaurants;

  private final AdministrationAccess admin;
  private final AuditLog audit;

  PartnerApplicationService(
      PartnerApplicationRepository partners,
      Clock clock,
      RestaurantService restaurants,
      AdministrationAccess admin,
      AuditLog audit) {
    this.admin = admin;
    this.audit = audit;
    this.partners = partners;
    this.clock = clock;
    this.restaurants = restaurants;
  }

  @Transactional
  public PartnerReceipt apply(
      PartnerInput input,
      @Nullable String subject,
      @Nullable String verifiedEmail,
      boolean emailVerified) {
    String applicantId = requireCustomer(subject);
    String email = input.email().strip().toLowerCase(Locale.ROOT);
    if (!emailVerified
        || verifiedEmail == null
        || !email.equals(verifiedEmail.strip().toLowerCase(Locale.ROOT))) {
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
    PartnerApplication application =
        partners.saveAndFlush(new PartnerApplication(input, clock.instant(), applicantId));
    return new PartnerReceipt(application.id().toString(), application.createdAt());
  }

  @Transactional
  public RestaurantView approve(UUID applicationId, String actor) {
    admin.requireSubject(actor);
    return approveLocked(applicationId, actor);
  }

  @Transactional
  public RestaurantView approveLegacy(UUID applicationId, @Nullable String key) {
    admin.require(key);
    return approveLocked(applicationId, AuditLog.LEGACY_ACTOR);
  }

  private RestaurantView approveLocked(UUID applicationId, String actor) {
    var application = lock(applicationId);
    var applicantId = application.applicantId();
    if (applicantId == null)
      throw error(HttpStatus.CONFLICT, "Нужна заявка подтверждённого аккаунта.");
    boolean approved = restaurants.hasApplication(applicationId);
    if (application.rejectedReason() != null) throw reviewed();
    var restaurant = restaurants.approve(applicationId, application.venue(), applicantId);
    if (!approved)
      audit.record(
          actor, "APPROVE", "APPLICATION", applicationId.toString(), null, "PENDING → APPROVED");
    return restaurant;
  }

  @Transactional
  public void reject(UUID id, String actor, String reason) {
    admin.requireSubject(actor);
    var application = lock(id);
    if (application.rejectedReason() != null || restaurants.hasApplication(id)) throw reviewed();
    application.reject(reason);
    audit.record(actor, "REJECT", "APPLICATION", id.toString(), reason, "PENDING → REJECTED");
  }

  public Optional<ApplicantStatus> status(String actor) {
    return partners
        .findFirstByApplicantId(requireCustomer(actor))
        .map(
            application -> {
              String reason = application.rejectedReason();
              String status = "PENDING";
              if (reason != null) status = "REJECTED";
              else if (restaurants.hasApplication(application.id())) status = "APPROVED";
              return new ApplicantStatus(application.id(), application.venue(), status, reason);
            });
  }

  public record ApplicantStatus(UUID id, String venue, String status, @Nullable String reason) {}

  private static org.springframework.web.server.ResponseStatusException reviewed() {
    return error(HttpStatus.CONFLICT, "Заявка уже рассмотрена.");
  }

  private PartnerApplication lock(UUID applicationId) {
    return partners
        .lockById(applicationId)
        .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Заявка не найдена."));
  }

  public List<PartnerView> partnerApplications() {
    return partners.findAllByOrderByCreatedAtDesc().stream().map(PartnerView::from).toList();
  }

  public kz.damtap.backend.shared.PageResponse<PartnerView> page(int page, int size) {
    var result =
        partners.findAll(
            org.springframework.data.domain.PageRequest.of(
                page,
                size,
                org.springframework.data.domain.Sort.by("createdAt", "id").descending()));
    return new kz.damtap.backend.shared.PageResponse<>(
        result.getContent().stream().map(PartnerView::from).toList(),
        page,
        size,
        result.getTotalElements());
  }
}

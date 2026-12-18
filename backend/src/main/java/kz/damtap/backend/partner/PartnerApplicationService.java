package kz.damtap.backend.partner;

import static kz.damtap.backend.shared.BusinessErrors.*;

import java.time.Clock;
import java.util.*;
import kz.damtap.backend.partner.PartnerModels.*;
import kz.damtap.backend.restaurant.RestaurantModels.RestaurantView;
import kz.damtap.backend.restaurant.RestaurantService;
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

  PartnerApplicationService(
      PartnerApplicationRepository partners, Clock clock, RestaurantService restaurants) {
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
  public RestaurantView approve(UUID applicationId) {
    var application =
        partners
            .lockById(applicationId)
            .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Заявка не найдена."));
    var applicantId = application.applicantId();
    if (applicantId == null)
      throw error(HttpStatus.CONFLICT, "Нужна заявка подтверждённого аккаунта.");
    return restaurants.approve(application.id(), application.venue(), applicantId);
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

package kz.damtap.backend.partner;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PartnerApplicationRepository extends JpaRepository<PartnerApplication, UUID> {
  Optional<PartnerApplication> findFirstByApplicantId(String applicantId);

  Optional<PartnerApplication> findFirstByEmailIgnoreCaseOrderByCreatedAtAsc(String email);

  @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
  @org.springframework.data.jpa.repository.Query(
      "select a from PartnerApplication a where a.id = :id")
  Optional<PartnerApplication> lockById(UUID id);

  List<PartnerApplication> findAllByOrderByCreatedAtDesc();
}

package kz.damtap.backend.partner;


import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PartnerApplicationRepository extends JpaRepository<PartnerApplication, UUID> {
    Optional<PartnerApplication> findFirstByApplicantId(String applicantId);
    Optional<PartnerApplication> findFirstByEmailIgnoreCaseOrderByCreatedAtAsc(String email);
    List<PartnerApplication> findAllByOrderByCreatedAtDesc();
}

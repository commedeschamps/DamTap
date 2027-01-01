package kz.damtap.backend.operations;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface OfferReconciliationRepository extends JpaRepository<OfferReconciliation, UUID> {}

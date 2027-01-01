package kz.damtap.backend.operations;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface OfferStockMovementRepository extends JpaRepository<OfferStockMovement, UUID> {}

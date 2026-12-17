package kz.damtap.backend.offer;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OfferPriceHistoryRepository extends JpaRepository<OfferPriceHistory, UUID> {
  List<OfferPriceHistory> findByOfferIdOrderByRecordedAtDescIdDesc(String offerId);

  org.springframework.data.domain.Page<OfferPriceHistory> findByOfferIdOrderByRecordedAtDescIdDesc(
      String offerId, org.springframework.data.domain.Pageable pageable);
}

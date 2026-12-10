package kz.damtap.backend.pricing;

import java.time.Instant;

/**
 * Experimental strategies implement this seam; eligibility and price guards stay in PricingService.
 */
public interface PricingStrategy {
  int unitPrice(PricingContext context, Instant evaluatedAt);

  default String name() {
    return "custom";
  }
}

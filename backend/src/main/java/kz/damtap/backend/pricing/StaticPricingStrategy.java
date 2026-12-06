package kz.damtap.backend.pricing;

import java.time.Instant;
import org.springframework.stereotype.Component;

@Component
final class StaticPricingStrategy implements PricingStrategy {
  public int unitPrice(PricingContext context, Instant evaluatedAt) {
    return context.currentPrice();
  }
}

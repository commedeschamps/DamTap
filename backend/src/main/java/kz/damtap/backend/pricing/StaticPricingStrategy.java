package kz.damtap.backend.pricing;

import java.time.Instant;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.pricing.strategy", havingValue = "static", matchIfMissing = true)
final class StaticPricingStrategy implements PricingStrategy {
  public int unitPrice(PricingContext context, Instant evaluatedAt) {
    return context.currentPrice();
  }

  @Override
  public String name() {
    return "static";
  }
}

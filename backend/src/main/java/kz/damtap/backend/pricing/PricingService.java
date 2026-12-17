package kz.damtap.backend.pricing;

import static kz.damtap.backend.shared.BusinessErrors.error;

import java.time.Clock;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class PricingService {
  private final PricingStrategy strategy;
  private final PricingStrategy staticPricing = new StaticPricingStrategy();
  private final Clock clock;

  public PricingService(PricingStrategy strategy, Clock clock) {
    this.strategy = strategy;
    this.clock = clock;
  }

  public PricingResult quote(PricingContext context) {
    var now = clock.instant();
    if (!context.endsAt().isAfter(now) || context.remainingInventory() == 0)
      throw error(HttpStatus.CONFLICT, "Предложение недоступно для покупки.");
    return new PricingResult(validatedUnitPrice(context, now), now);
  }

  public int effectivePrice(PricingContext context) {
    return effectivePrice(context, clock.instant());
  }

  public int effectivePrice(PricingContext context, Instant now) {
    if (!context.endsAt().isAfter(now) || context.remainingInventory() == 0) {
      return context.currentPrice();
    }
    return validatedUnitPrice(context, now);
  }

  public String strategyName() {
    return strategy.name();
  }

  public String strategyName(PricingContext context) {
    return strategyFor(context).name();
  }

  private PricingStrategy strategyFor(PricingContext context) {
    return context.mode() == PricingMode.STATIC ? staticPricing : strategy;
  }

  private int validatedUnitPrice(PricingContext context, Instant now) {
    int price = strategyFor(context).unitPrice(context, now);
    if (price < context.minimumPrice() || price > context.retailPrice() || price > 1_000_000)
      throw new IllegalStateException("Pricing strategy violated price constraints");
    return price;
  }
}

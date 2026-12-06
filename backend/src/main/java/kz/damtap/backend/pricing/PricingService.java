package kz.damtap.backend.pricing;

import java.time.Clock;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import static kz.damtap.backend.shared.BusinessErrors.error;

@Service
public class PricingService {
    private final PricingStrategy strategy;
    private final Clock clock;
    public PricingService(PricingStrategy strategy, Clock clock) { this.strategy=strategy; this.clock=clock; }
    public PricingResult quote(PricingContext context) {
        var now = clock.instant();
        if (!context.endsAt().isAfter(now) || context.remainingInventory() == 0)
            throw error(HttpStatus.CONFLICT, "Предложение недоступно для покупки.");
        int price = strategy.unitPrice(context, now);
        if (price < context.minimumPrice() || price > context.retailPrice() || price > 1_000_000)
            throw new IllegalStateException("Pricing strategy violated price constraints");
        return new PricingResult(price, now);
    }
}

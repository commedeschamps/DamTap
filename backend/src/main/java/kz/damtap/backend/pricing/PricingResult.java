package kz.damtap.backend.pricing;

import java.time.Instant;

public record PricingResult(int unitPrice, Instant evaluatedAt) {}

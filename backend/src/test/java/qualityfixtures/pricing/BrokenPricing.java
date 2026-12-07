package qualityfixtures.pricing;

public final class BrokenPricing {
  private double unitPrice;

  public BrokenPricing(double unitPrice) {
    this.unitPrice = unitPrice;
  }

  public double unitPrice() {
    return unitPrice;
  }

  public void overwrite(double value) {
    unitPrice = value;
  }

  public java.time.Instant evaluateTime() {
    return java.time.Instant.now();
  }
}

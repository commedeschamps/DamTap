package kz.damtap.backend.customer;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.customer-outbox.enabled", matchIfMissing = true)
public class NotificationWorker {
  private static final Logger LOG = LoggerFactory.getLogger(NotificationWorker.class);
  private static final int BATCH = 25;

  private final OutboxQueue queue;
  private final NotificationDelivery delivery;

  NotificationWorker(OutboxQueue queue, NotificationDelivery delivery) {
    this.queue = queue;
    this.delivery = delivery;
  }

  @Scheduled(
      initialDelayString = "${app.customer-outbox.delay:PT15S}",
      fixedDelayString = "${app.customer-outbox.delay:PT15S}")
  public void runBatch() {
    for (int index = 0; index < BATCH; index++) {
      var next = queue.claim();
      if (next.isEmpty()) return;
      var claim = next.get();
      try {
        delivery.deliver(claim);
      } catch (RuntimeException failure) {
        queue.retry(claim);
        LOG.atWarn()
            .addKeyValue("eventKey", claim.key())
            .addKeyValue("attempt", claim.attempt())
            .addKeyValue("failureType", failure.getClass().getSimpleName())
            .log("Customer notification delivery failed");
      }
    }
  }
}

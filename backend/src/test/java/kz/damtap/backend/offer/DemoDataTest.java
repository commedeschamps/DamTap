package kz.damtap.backend.offer;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.DefaultApplicationArguments;

class DemoDataTest {
  private final Instant now = Instant.parse("2026-12-12T12:00:00Z");

  @Test
  void seedUsesIndividualPickupWindows() throws Exception {
    OfferRepository repository = mock(OfferRepository.class);
    new DemoData(
            repository,
            new ObjectMapper().findAndRegisterModules(),
            Clock.fixed(now, ZoneOffset.UTC),
            0)
        .run(new DefaultApplicationArguments());
    var capture = ArgumentCaptor.forClass(Offer.class);
    verify(repository, times(20)).save(capture.capture());
    assertThat(capture.getAllValues())
        .extracting(Offer::endsAt)
        .contains(now.plusSeconds(3600), now.plusSeconds(8280), now.plusSeconds(20520))
        .allMatch(end -> end.isAfter(now) && !end.isAfter(now.plusSeconds(20520)));
  }

  @Test
  void explicitMinimumCanExtendDemoWindows() throws Exception {
    OfferRepository repository = mock(OfferRepository.class);
    var seed =
        new DemoData(
            repository,
            new ObjectMapper().findAndRegisterModules(),
            Clock.fixed(now, ZoneOffset.UTC),
            720);
    seed.run(new DefaultApplicationArguments());
    var capture = ArgumentCaptor.forClass(Offer.class);
    verify(repository, times(20)).save(capture.capture());
    assertThat(capture.getAllValues())
        .allSatisfy(
            offer -> {
              assertThat(offer.endsAt()).isAfter(now.plusSeconds(30L * 86400));
              assertThat(offer.pickupStartsAt()).isBefore(now);
              assertThat(offer.quantityLeft()).isPositive();
            });
  }

  @Test
  void restartingNeverChangesExistingInventoryOrDeadlines() throws Exception {
    OfferRepository repository = mock(OfferRepository.class);
    when(repository.count()).thenReturn(1L);
    var seed =
        new DemoData(
            repository,
            new ObjectMapper().findAndRegisterModules(),
            Clock.fixed(now, ZoneOffset.UTC),
            720);
    seed.run(new DefaultApplicationArguments());
    verify(repository, never()).save(any());
  }
}

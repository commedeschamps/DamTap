package kz.damtap.backend;

import static org.assertj.core.api.Assertions.*;

import com.tngtech.archunit.core.importer.ClassFileImporter;
import org.junit.jupiter.api.Test;

class ArchitectureGateRegressionTest {
  @Test
  void controllersCannotBypassRepositoriesThroughEntityManager() {
    var classes =
        new ClassFileImporter().importClasses(qualityfixtures.PersistenceController.class);
    var result = EngineeringArchitectureRules.CONTROLLERS_HAVE_NO_PERSISTENCE.evaluate(classes);
    assertThat(result.hasViolation()).isTrue();
    assertThat(result.getFailureReport().getDetails())
        .anyMatch(detail -> detail.contains("EntityManager"));
  }

  @Test
  void unsafeMoneySystemTimeAndMutablePriceSnapshotsAreRejected() {
    var classes =
        new ClassFileImporter().importClasses(qualityfixtures.pricing.BrokenPricing.class);
    for (var rule :
        java.util.List.of(
            EngineeringArchitectureRules.PRICING_HAS_NO_FLOATING_POINT,
            EngineeringArchitectureRules.PRICING_USES_INJECTED_TIME,
            EngineeringArchitectureRules.SNAPSHOT_ONLY_WRITTEN_BY_CONSTRUCTOR))
      assertThat(rule.evaluate(classes).hasViolation()).as(rule.getDescription()).isTrue();
  }
}

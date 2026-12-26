package kz.damtap.backend;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.*;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.*;
import com.tngtech.archunit.lang.ArchRule;

@AnalyzeClasses(
    packages = "kz.damtap.backend",
    importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {
  @ArchTest
  static final ArchRule modulesHaveNoCycles =
      slices().matching("kz.damtap.backend.(*)..").should().beFreeOfCycles();

  @ArchTest
  static final ArchRule controllersDoNotAccessPersistence =
      noClasses()
          .that()
          .areAnnotatedWith(org.springframework.web.bind.annotation.RestController.class)
          .should()
          .dependOnClassesThat()
          .areAssignableTo(org.springframework.data.repository.Repository.class);

  @ArchTest
  static final ArchRule controllersDoNotExposeEntities =
      noClasses()
          .that()
          .areAnnotatedWith(org.springframework.web.bind.annotation.RestController.class)
          .should()
          .dependOnClassesThat()
          .areAnnotatedWith(jakarta.persistence.Entity.class);

  @ArchTest
  static final ArchRule offerRepositoryIsInternal =
      classes()
          .that()
          .haveSimpleName("OfferRepository")
          .should()
          .onlyBeAccessed()
          .byAnyPackage("..offer..");

  @ArchTest
  static final ArchRule reservationRepositoryIsInternal =
      classes()
          .that()
          .haveSimpleName("ReservationRepository")
          .should()
          .onlyBeAccessed()
          .byAnyPackage("..reservation..");

  @ArchTest
  static final ArchRule partnerRepositoryIsInternal =
      classes()
          .that()
          .haveSimpleName("PartnerApplicationRepository")
          .should()
          .onlyBeAccessed()
          .byAnyPackage("..partner..");

  @ArchTest
  static final ArchRule pricingDoesNotDependOnMarketplace =
      noClasses()
          .that()
          .resideInAPackage("..pricing..")
          .should()
          .dependOnClassesThat()
          .resideInAnyPackage("..offer..", "..reservation..", "..partner..", "..security..");

  @ArchTest
  static final ArchRule sharedDoesNotDependOnFeatures =
      noClasses()
          .that()
          .resideInAPackage("..shared..")
          .should()
          .dependOnClassesThat()
          .resideInAnyPackage(
              "..offer..",
              "..reservation..",
              "..partner..",
              "..pricing..",
              "..security..",
              "..analytics..");

  // Guard the prerequisites of the three time-limited Spring 6.2 advisory assessments.
  @ArchTest
  static final ArchRule noServerSideViewsOrFunctionalSse =
      noClasses()
          .should()
          .dependOnClassesThat()
          .resideInAnyPackage(
              "org.springframework.web.servlet.view..",
              "org.springframework.web.servlet.function..");

  @ArchTest
  static final ArchRule noEscapedBindingErrors =
      noClasses()
          .should()
          .dependOnClassesThat()
          .haveFullyQualifiedName("org.springframework.web.bind.EscapedErrors");

  @ArchTest
  static final ArchRule noReviewedSpringAdvisoryApis =
      noClasses()
          .should()
          .dependOnClassesThat()
          .resideInAnyPackage("org.springframework.web.reactive..")
          .orShould()
          .dependOnClassesThat()
          .haveFullyQualifiedName("org.springframework.security.web.util.matcher.ELRequestMatcher")
          .orShould()
          .dependOnClassesThat()
          .haveFullyQualifiedName(
              "org.springframework.boot.actuate.autoconfigure.security.servlet.EndpointRequest")
          .orShould()
          .dependOnClassesThat()
          .haveFullyQualifiedName(
              "org.springframework.boot.autoconfigure.security.servlet.PathRequest");

  @ArchTest
  static final ArchRule modelAttributeParametersAreScalarRecords =
      methods()
          .should(
              new com.tngtech.archunit.lang.ArchCondition<
                  com.tngtech.archunit.core.domain.JavaMethod>(
                  "bind @ModelAttribute only to flat scalar records") {
                private final java.util.Set<String> allowed =
                    java.util.Set.of("java.time.LocalDate", "java.util.UUID");

                @Override
                public void check(
                    com.tngtech.archunit.core.domain.JavaMethod method,
                    com.tngtech.archunit.lang.ConditionEvents events) {
                  for (var parameter : method.getParameters()) {
                    if (!parameter.isAnnotatedWith(
                        org.springframework.web.bind.annotation.ModelAttribute.class)) {
                      continue;
                    }
                    var type = parameter.getRawType();
                    if (!type.isRecord()) {
                      events.add(
                          com.tngtech.archunit.lang.SimpleConditionEvent.violated(
                              method,
                              method.getFullName()
                                  + " binds @ModelAttribute to non-record "
                                  + type.getName()));
                      continue;
                    }
                    for (var field : type.getFields()) {
                      if (field
                          .getModifiers()
                          .contains(com.tngtech.archunit.core.domain.JavaModifier.STATIC)) {
                        continue;
                      }
                      if (!allowed.contains(field.getRawType().getName())) {
                        events.add(
                            com.tngtech.archunit.lang.SimpleConditionEvent.violated(
                                method,
                                method.getFullName()
                                    + " binds @ModelAttribute field "
                                    + field.getName()
                                    + " of type "
                                    + field.getRawType().getName()));
                      }
                    }
                  }
                }
              });

  @ArchTest
  static final ArchRule controllersHaveNoPersistence =
      EngineeringArchitectureRules.CONTROLLERS_HAVE_NO_PERSISTENCE;

  @ArchTest
  static final ArchRule businessHasNoSecurityImplementation =
      EngineeringArchitectureRules.BUSINESS_HAS_NO_SECURITY_IMPLEMENTATION;

  @ArchTest
  static final ArchRule pricingHasNoWebDependencies =
      EngineeringArchitectureRules.PRICING_HAS_NO_WEB_DEPENDENCIES;

  @ArchTest
  static final ArchRule pricingHasNoFloatingPoint =
      EngineeringArchitectureRules.PRICING_HAS_NO_FLOATING_POINT;

  @ArchTest
  static final ArchRule pricingUsesInjectedTime =
      EngineeringArchitectureRules.PRICING_USES_INJECTED_TIME;

  @ArchTest
  static final ArchRule snapshotOnlyInitializedOnce =
      EngineeringArchitectureRules.SNAPSHOT_ONLY_WRITTEN_BY_CONSTRUCTOR;

  @ArchTest
  static final ArchRule partnerStaysInOwnModule =
      EngineeringArchitectureRules.PARTNER_STAYS_IN_OWN_BUSINESS_MODULE;

  @ArchTest
  static final ArchRule offerDoesNotDependOnDownstreamModules =
      EngineeringArchitectureRules.OFFER_DOES_NOT_DEPEND_ON_RESERVATIONS_OR_PARTNERS;

  @ArchTest
  static final ArchRule reservationsUseExportedOfferBoundary =
      EngineeringArchitectureRules.RESERVATIONS_USE_EXPORTED_OFFER_BOUNDARY;
}

package kz.damtap.backend;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.*;

import com.tngtech.archunit.core.domain.*;
import com.tngtech.archunit.lang.*;

final class EngineeringArchitectureRules {
  private EngineeringArchitectureRules() {}

  static final ArchRule CONTROLLERS_HAVE_NO_PERSISTENCE =
      noClasses()
          .that()
          .areAnnotatedWith(org.springframework.web.bind.annotation.RestController.class)
          .should()
          .dependOnClassesThat()
          .resideInAnyPackage("org.springframework.jdbc..")
          .orShould()
          .dependOnClassesThat()
          .haveFullyQualifiedName("jakarta.persistence.EntityManager")
          .orShould()
          .dependOnClassesThat()
          .haveFullyQualifiedName("org.hibernate.Session");
  static final ArchRule BUSINESS_HAS_NO_SECURITY_IMPLEMENTATION =
      noClasses()
          .that()
          .resideInAnyPackage(
              "..offer..", "..reservation..", "..partner..", "..restaurant..", "..analytics..")
          .and()
          .areNotAnnotatedWith(org.springframework.web.bind.annotation.RestController.class)
          .should()
          .dependOnClassesThat()
          .resideInAnyPackage("kz.damtap.backend.security..", "org.springframework.security..");
  static final ArchRule PRICING_HAS_NO_WEB_DEPENDENCIES =
      noClasses()
          .that()
          .resideInAPackage("..pricing..")
          .should()
          .dependOnClassesThat()
          .resideInAnyPackage("org.springframework.web..", "jakarta.servlet..")
          .orShould()
          .dependOnClassesThat()
          .haveSimpleNameEndingWith("Controller");
  static final ArchRule PRICING_HAS_NO_FLOATING_POINT =
      classes()
          .that()
          .resideInAPackage("..pricing..")
          .should(
              new ArchCondition<JavaClass>(
                  "avoid floating-point fields, parameters and results in pricing") {
                @Override
                public void check(JavaClass type, ConditionEvents events) {
                  for (JavaField field : type.getFields())
                    checkType(field.getRawType(), field.getFullName(), events);
                  for (JavaMethod method : type.getMethods()) {
                    checkType(method.getRawReturnType(), method.getFullName(), events);
                    for (JavaClass parameter : method.getRawParameterTypes())
                      checkType(parameter, method.getFullName(), events);
                  }
                }
              });

  private static void checkType(JavaClass type, String location, ConditionEvents events) {
    if (java.util.Set.of("float", "double", "java.lang.Float", "java.lang.Double")
        .contains(type.getName()))
      events.add(
          SimpleConditionEvent.violated(location, location + " uses floating-point pricing"));
  }

  static final ArchRule PRICING_USES_INJECTED_TIME =
      noClasses()
          .that()
          .resideInAPackage("..pricing..")
          .should()
          .callMethod(java.time.Instant.class, "now")
          .orShould()
          .callMethod(System.class, "currentTimeMillis")
          .orShould()
          .callMethod(java.time.Clock.class, "systemUTC")
          .orShould()
          .callMethod(java.time.Clock.class, "systemDefaultZone");
  static final ArchRule SNAPSHOT_ONLY_WRITTEN_BY_CONSTRUCTOR =
      fields()
          .that()
          .haveName("unitPrice")
          .should(
              new ArchCondition<JavaField>("only initialize confirmed unit price in constructors") {
                @Override
                public void check(JavaField field, ConditionEvents events) {
                  for (JavaFieldAccess access : field.getAccessesToSelf()) {
                    if (access.getAccessType() == JavaFieldAccess.AccessType.SET
                        && !(access.getOrigin() instanceof JavaConstructor))
                      events.add(
                          SimpleConditionEvent.violated(
                              access,
                              "Confirmed unitPrice modified outside constructor: "
                                  + access.getDescription()));
                  }
                }
              });
  static final ArchRule PARTNER_STAYS_IN_OWN_BUSINESS_MODULE =
      noClasses()
          .that()
          .resideInAPackage("..partner..")
          .should()
          .dependOnClassesThat()
          .resideInAnyPackage("..offer..", "..reservation..", "..pricing..");
  static final ArchRule OFFER_DOES_NOT_DEPEND_ON_RESERVATIONS_OR_PARTNERS =
      noClasses()
          .that()
          .resideInAPackage("..offer..")
          .should()
          .dependOnClassesThat()
          .resideInAnyPackage("..reservation..", "..partner..");
  static final ArchRule RESERVATIONS_USE_EXPORTED_OFFER_BOUNDARY =
      noClasses()
          .that()
          .resideInAPackage("..reservation..")
          .should()
          .dependOnClassesThat(
              new com.tngtech.archunit.base.DescribedPredicate<JavaClass>(
                  "be an internal offer implementation") {
                @Override
                public boolean test(JavaClass type) {
                  return type.getPackageName().equals("kz.damtap.backend.offer")
                      && !java.util.Set.of("Offer", "OfferService").contains(type.getSimpleName());
                }
              });
}

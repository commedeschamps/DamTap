package kz.damtap.backend;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.*;
import com.tngtech.archunit.lang.ArchRule;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.*;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

@AnalyzeClasses(packages = "kz.damtap.backend", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {
    @ArchTest static final ArchRule modulesHaveNoCycles = slices().matching("kz.damtap.backend.(*)..")
            .should().beFreeOfCycles();
    @ArchTest static final ArchRule controllersDoNotAccessPersistence = noClasses()
            .that().areAnnotatedWith(org.springframework.web.bind.annotation.RestController.class)
            .should().dependOnClassesThat().areAssignableTo(org.springframework.data.repository.Repository.class);
    @ArchTest static final ArchRule controllersDoNotExposeEntities = noClasses()
            .that().areAnnotatedWith(org.springframework.web.bind.annotation.RestController.class)
            .should().dependOnClassesThat().areAnnotatedWith(jakarta.persistence.Entity.class);
    @ArchTest static final ArchRule offerRepositoryIsInternal = classes().that().haveSimpleName("OfferRepository")
            .should().onlyBeAccessed().byAnyPackage("..offer..");
    @ArchTest static final ArchRule reservationRepositoryIsInternal = classes().that().haveSimpleName("ReservationRepository")
            .should().onlyBeAccessed().byAnyPackage("..reservation..");
    @ArchTest static final ArchRule partnerRepositoryIsInternal = classes().that().haveSimpleName("PartnerApplicationRepository")
            .should().onlyBeAccessed().byAnyPackage("..partner..");
    @ArchTest static final ArchRule pricingDoesNotDependOnMarketplace = noClasses().that().resideInAPackage("..pricing..")
            .should().dependOnClassesThat().resideInAnyPackage("..offer..", "..reservation..", "..partner..", "..security..");
    @ArchTest static final ArchRule sharedDoesNotDependOnFeatures = noClasses().that().resideInAPackage("..shared..")
            .should().dependOnClassesThat().resideInAnyPackage("..offer..", "..reservation..", "..partner..", "..pricing..", "..security..");
}

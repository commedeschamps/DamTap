package kz.damtap.backend.config;

import org.springframework.context.annotation.*;
import org.springframework.core.env.Environment;

@Configuration
@Profile("prod")
class ProductionConfiguration {
    ProductionConfiguration(Environment environment) {
        if (environment.matchesProfiles("dev", "test"))
            throw new IllegalStateException("Production cannot use development or test profiles");
        required(environment, "spring.datasource.username");
        required(environment, "spring.datasource.password");
        required(environment, "app.customer-jwt-audience");
        if (!required(environment, "spring.datasource.url").startsWith("jdbc:postgresql:"))
            throw new IllegalStateException("Production requires PostgreSQL");
        if (!required(environment, "app.customer-jwt-issuer").startsWith("https://"))
            throw new IllegalStateException("Production requires an HTTPS OIDC issuer");
        if (!"validate".equals(environment.getProperty("spring.jpa.hibernate.ddl-auto"))
                || !environment.getProperty("spring.flyway.enabled", Boolean.class, false)
                || environment.getProperty("app.seed-demo", Boolean.class, true))
            throw new IllegalStateException("Production requires Flyway, schema validation and disabled demo seeding");
    }
    private static String required(Environment environment, String name) {
        String value = environment.getRequiredProperty(name);
        if (value.isBlank() || value.contains("${")) throw new IllegalStateException("Missing setting: " + name);
        return value;
    }
}

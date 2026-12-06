package kz.damtap.backend;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.containers.PostgreSQLContainer;

/** No Docker fallback to H2: explicit postgres-it must really test PostgreSQL or fail. */
final class PostgresTestDatabase {
    private static final PostgreSQLContainer<?> CONTAINER;
    static {
        if (System.getenv("TEST_DB_URL") == null) {
            CONTAINER = new PostgreSQLContainer<>("postgres:17-alpine");
            CONTAINER.start();
        } else { CONTAINER = null; }
    }
    private PostgresTestDatabase() {}
    static void configure(DynamicPropertyRegistry registry) {
        if (CONTAINER != null) {
            registry.add("spring.datasource.url", CONTAINER::getJdbcUrl);
            registry.add("spring.datasource.username", CONTAINER::getUsername);
            registry.add("spring.datasource.password", CONTAINER::getPassword);
        } else {
            String url = System.getenv("TEST_DB_URL");
            if (!url.startsWith("jdbc:postgresql://") || !url.split("\\?", 2)[0].endsWith("/damtap_refactor_test"))
                throw new IllegalArgumentException("External integration tests require a disposable database named damtap_refactor_test");
            registry.add("spring.datasource.url", () -> url);
            registry.add("spring.datasource.username", () -> System.getenv("TEST_DB_USER"));
            registry.add("spring.datasource.password", () -> System.getenv("TEST_DB_PASSWORD"));
        }
    }
}

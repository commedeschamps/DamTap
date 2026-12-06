package kz.damtap.backend.config;

import io.swagger.v3.oas.models.*;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.*;

@Configuration
class OpenApiConfiguration {
  @Bean
  OpenAPI marketplaceApi() {
    return new OpenAPI()
        .info(
            new Info()
                .title("DamTap Marketplace API")
                .version("1.0")
                .description(
                    "Whole-KZT prices. Bearer auth for customer resources; separate admin key for /api/admin/**."))
        .components(
            new Components()
                .addSecuritySchemes(
                    "customerBearer",
                    new SecurityScheme()
                        .type(SecurityScheme.Type.HTTP)
                        .scheme("bearer")
                        .bearerFormat("JWT"))
                .addSecuritySchemes(
                    "adminKey",
                    new SecurityScheme()
                        .type(SecurityScheme.Type.APIKEY)
                        .in(SecurityScheme.In.HEADER)
                        .name("X-Admin-Key")));
  }
}

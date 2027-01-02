package kz.damtap.backend.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.proc.DefaultJOSEObjectTypeVerifier;
import java.net.URI;
import kz.damtap.backend.shared.ApiProblems;
import kz.damtap.backend.shared.BusinessErrors;
import kz.damtap.backend.shared.DependencyMetrics;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.client.RestOperations;
import org.springframework.web.client.RestTemplate;

@Configuration
public class CustomerSecurity {
  @Bean
  SecurityFilterChain apiSecurity(
      HttpSecurity http,
      ObjectProvider<JwtDecoder> providedDecoder,
      ObjectMapper mapper,
      PlatformAccess platformAccess,
      DependencyMetrics metrics,
      @Value("${app.customer-jwt-issuer:}") String issuer,
      @Value("${app.customer-jwt-audience:}") String audience,
      @Value("${app.customer-jwt-jwks-uri:}") String jwksUri)
      throws Exception {
    JwtDecoder decoder = providedDecoder.getIfAvailable();
    if (decoder == null && !issuer.isBlank() && !audience.isBlank()) {
      requireHttps(issuer, "CUSTOMER_JWT_ISSUER");
      if (!jwksUri.isBlank()) requireHttps(jwksUri, "CUSTOMER_JWT_JWKS_URI");
      decoder = managedDecoder(issuer, audience, jwksUri);
    }
    boolean configured = decoder != null;
    JwtDecoder verifiedDecoder =
        decoder != null
            ? decoder
            : token -> {
              throw new BadJwtException("Customer authentication is not configured");
            };
    http.addFilterAfter(
        new PlatformAccessFilter(platformAccess, mapper, metrics),
        org.springframework.security.oauth2.server.resource.web.authentication
            .BearerTokenAuthenticationFilter.class);
    http.cors(org.springframework.security.config.Customizer.withDefaults())
        .csrf(CustomerSecurity::disableCsrfForBearerAuthentication)
        .sessionManagement(
            session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .requestCache(cache -> cache.disable())
        .authorizeHttpRequests(
            access ->
                access
                    .requestMatchers(
                        "/api/reservations",
                        "/api/reservations/**",
                        "/api/v2/reservations",
                        "/api/customer/**",
                        "/api/partner/**",
                        "/api/administration/**")
                    .authenticated()
                    .requestMatchers("/api/partner-applications/me")
                    .authenticated()
                    .requestMatchers(HttpMethod.POST, "/api/partner-applications")
                    .authenticated()
                    .anyRequest()
                    .permitAll())
        .oauth2ResourceServer(
            oauth ->
                oauth
                    .jwt(jwt -> jwt.decoder(verifiedDecoder))
                    .authenticationEntryPoint(
                        (request, response, exception) -> {
                          boolean identityUnavailable =
                              exception.getCause() instanceof IdentityUnavailable;
                          if (identityUnavailable) metrics.identityUnavailable();
                          boolean unavailable = !configured || identityUnavailable;
                          var status =
                              unavailable
                                  ? HttpStatus.SERVICE_UNAVAILABLE
                                  : HttpStatus.UNAUTHORIZED;
                          response.setStatus(status.value());
                          if (!unavailable) response.setHeader("WWW-Authenticate", "Bearer");
                          response.setContentType("application/problem+json;charset=UTF-8");
                          var problem =
                              ApiProblems.of(
                                  status, "Требуется действительный токен пользователя.");
                          if (!configured) {
                            problem = ApiProblems.of(status, "Проверка токенов не настроена.");
                            problem.setProperty("authCode", "AUTH_CONFIGURATION");
                          } else if (identityUnavailable) {
                            problem =
                                ApiProblems.of(
                                    status, "Поставщик авторизации временно недоступен.");
                            problem.setProperty("authCode", "AUTH_PROVIDER");
                          }
                          mapper.writeValue(response.getOutputStream(), problem);
                        }));
    return http.build();
  }

  private static JwtDecoder managedDecoder(String issuer, String audience, String jwksUri) {
    JwtDecoder delegate =
        new SupplierJwtDecoder(
            () -> {
              var requestFactory = new SimpleClientHttpRequestFactory();
              requestFactory.setConnectTimeout(2000);
              requestFactory.setReadTimeout(3000);
              var rest = new RestTemplate(requestFactory);
              var builder =
                  jwksUri.isBlank()
                      ? NimbusJwtDecoder.withIssuerLocation(issuer)
                      : NimbusJwtDecoder.withJwkSetUri(jwksUri);
              return configureDecoder(builder, issuer, audience, rest);
            });
    return token -> {
      try {
        return delegate.decode(token);
      } catch (BadJwtException rejected) {
        throw rejected;
      } catch (JwtException | JwtDecoderInitializationException unavailable) {
        // The bearer filter passes this cause to our entry point without exposing it to clients.
        throw new IdentityUnavailable(unavailable);
      }
    };
  }

  static NimbusJwtDecoder buildJwkSetDecoder(
      String issuer, String audience, String jwksUri, RestOperations rest) {
    return configureDecoder(NimbusJwtDecoder.withJwkSetUri(jwksUri), issuer, audience, rest);
  }

  static NimbusJwtDecoder configureDecoder(
      NimbusJwtDecoder.JwkSetUriJwtDecoderBuilder builder,
      String issuer,
      String audience,
      RestOperations rest) {
    var trusted =
        builder
            .jwsAlgorithms(
                algorithms -> {
                  algorithms.add(SignatureAlgorithm.RS256);
                  algorithms.add(SignatureAlgorithm.ES256);
                  algorithms.add(SignatureAlgorithm.ES384);
                })
            .jwtProcessorCustomizer(
                processor ->
                    processor.setJWSTypeVerifier(
                        new DefaultJOSEObjectTypeVerifier<>(
                            JOSEObjectType.JWT, new JOSEObjectType("at+jwt"), null)))
            .restOperations(rest)
            .build();
    trusted.setJwtValidator(validators(issuer, audience));
    return trusted;
  }

  private static void requireHttps(String value, String setting) {
    URI uri = parseUri(value);
    if (uri == null
        || !"https".equals(uri.getScheme())
        || uri.getHost() == null
        || uri.getUserInfo() != null
        || uri.getFragment() != null) {
      throw new IllegalArgumentException(setting + " must be an HTTPS URL");
    }
  }

  @Nullable
  private static URI parseUri(String value) {
    try {
      return URI.create(value);
    } catch (IllegalArgumentException invalid) {
      return null;
    }
  }

  @NonNull
  public static Jwt requireToken(@Nullable Jwt token) {
    if (token == null) throw BusinessErrors.customerRequired();
    return token;
  }

  @NonNull
  public static String requireSubject(@Nullable Jwt token) {
    return BusinessErrors.requireCustomer(requireToken(token).getSubject());
  }

  private static final class IdentityUnavailable extends BadJwtException {
    IdentityUnavailable(RuntimeException failure) {
      super("Identity verification unavailable", failure);
    }
  }

  /** Stateless Authorization headers and admin keys are never inferred from cookies. */
  private static void disableCsrfForBearerAuthentication(
      org.springframework.security.config.annotation.web.configurers.CsrfConfigurer<HttpSecurity>
          csrf) {
    csrf.disable();
  }

  public static org.springframework.security.oauth2.core.OAuth2TokenValidator<Jwt> validators(
      String issuer, String audience) {
    return new DelegatingOAuth2TokenValidator<>(
        JwtValidators.createDefaultWithIssuer(issuer),
        new JwtClaimValidator<Object>("exp", expiry -> expiry != null),
        new JwtClaimValidator<java.util.List<String>>(
            "aud", values -> values != null && values.contains(audience)),
        new JwtClaimValidator<String>(
            "sub", subject -> subject != null && !subject.isBlank() && subject.length() <= 200));
  }
}

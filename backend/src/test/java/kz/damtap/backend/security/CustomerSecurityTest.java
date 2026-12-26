package kz.damtap.backend.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.ECDSASigner;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.Curve;
import com.nimbusds.jose.jwk.ECKey;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.ECKeyGenerator;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

class CustomerSecurityTest {
  private static final String ISSUER = "https://idp.example.invalid/oidc";
  private static final String JWKS_URI = "https://idp.example.invalid/oidc/jwks";
  private static final String AUDIENCE = "https://api.damtap.kz";

  @Test
  void jwkSetDecoderAcceptsEs384AndRs256AndRejectsInvalidTokens() throws Exception {
    ECKey ecKey = new ECKeyGenerator(Curve.P_384).keyID("logto-es384").generate();
    RSAKey rsaKey = new RSAKeyGenerator(2048).keyID("keycloak-rs256").generate();
    String jwksJson = new JWKSet(List.of(ecKey.toPublicJWK(), rsaKey.toPublicJWK())).toString();

    RestTemplate rest = new RestTemplate();
    MockRestServiceServer server =
        MockRestServiceServer.bindTo(rest).ignoreExpectOrder(true).build();
    server
        .expect(ExpectedCount.manyTimes(), requestTo(JWKS_URI))
        .andRespond(withSuccess(jwksJson, MediaType.APPLICATION_JSON));

    var decoder = CustomerSecurity.buildJwkSetDecoder(ISSUER, AUDIENCE, JWKS_URI, rest);

    String es384Token = signEc(ecKey, ISSUER, AUDIENCE, "logto-user", new JOSEObjectType("at+jwt"));
    var es384Jwt = decoder.decode(es384Token);
    assertThat(es384Jwt.getSubject()).isEqualTo("logto-user");
    assertThat(es384Jwt.getAudience()).containsExactly(AUDIENCE);

    String logoutJwt =
        signEc(ecKey, ISSUER, AUDIENCE, "logto-user", new JOSEObjectType("logout+jwt"));
    assertThatThrownBy(() -> decoder.decode(logoutJwt)).isInstanceOf(JwtException.class);

    String rs256Token = signRsa(rsaKey, ISSUER, AUDIENCE, "keycloak-user");
    var rs256Jwt = decoder.decode(rs256Token);
    assertThat(rs256Jwt.getSubject()).isEqualTo("keycloak-user");
    assertThat(rs256Jwt.getAudience()).containsExactly(AUDIENCE);

    String hs256Token = signHs256(ISSUER, AUDIENCE, "attacker");
    assertThatThrownBy(() -> decoder.decode(hs256Token)).isInstanceOf(JwtException.class);

    String wrongAudience =
        signEc(ecKey, ISSUER, "https://other.invalid", "logto-user", new JOSEObjectType("at+jwt"));
    assertThatThrownBy(() -> decoder.decode(wrongAudience)).isInstanceOf(JwtException.class);

    String wrongIssuer =
        signEc(ecKey, "https://wrong.invalid/oidc", AUDIENCE, "logto-user", JOSEObjectType.JWT);
    assertThatThrownBy(() -> decoder.decode(wrongIssuer)).isInstanceOf(JwtException.class);
  }

  private static JWTClaimsSet claims(String issuer, String audience, String subject) {
    Instant now = Instant.now();
    return new JWTClaimsSet.Builder()
        .issuer(issuer)
        .audience(List.of(audience))
        .subject(subject)
        .issueTime(Date.from(now.minusSeconds(60)))
        .expirationTime(Date.from(now.plusSeconds(300)))
        .build();
  }

  private static String signEc(
      ECKey key, String issuer, String audience, String subject, JOSEObjectType type)
      throws Exception {
    var header = new JWSHeader.Builder(JWSAlgorithm.ES384).keyID(key.getKeyID()).type(type).build();
    var jwt = new SignedJWT(header, claims(issuer, audience, subject));
    jwt.sign(new ECDSASigner(key));
    return jwt.serialize();
  }

  private static String signRsa(RSAKey key, String issuer, String audience, String subject)
      throws Exception {
    var header =
        new JWSHeader.Builder(JWSAlgorithm.RS256)
            .keyID(key.getKeyID())
            .type(JOSEObjectType.JWT)
            .build();
    var jwt = new SignedJWT(header, claims(issuer, audience, subject));
    jwt.sign(new RSASSASigner(key));
    return jwt.serialize();
  }

  private static String signHs256(String issuer, String audience, String subject) throws Exception {
    var header = new JWSHeader.Builder(JWSAlgorithm.HS256).build();
    var jwt = new SignedJWT(header, claims(issuer, audience, subject));
    jwt.sign(new MACSigner("symmetric-secret-must-be-rejected-0123456789".getBytes()));
    return jwt.serialize();
  }
}

package kz.damtap.backend;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(
    properties = {
      "spring.datasource.url=jdbc:h2:mem:identity-availability;DB_CLOSE_DELAY=-1",
      "spring.jpa.hibernate.ddl-auto=create-drop",
      "app.seed-demo=false",
      "app.customer-jwt-issuer=https://127.0.0.1:1/realm",
      "app.customer-jwt-audience=damtap"
    })
@AutoConfigureMockMvc
class IdentityAvailabilityTest {
  @Autowired MockMvc mvc;

  @Test
  void catalogueStaysPublicWhenDiscoveryIsUnavailable() throws Exception {
    mvc.perform(get("/api/v2/offers")).andExpect(status().isOk());
    mvc.perform(get("/api/v2/reservations")).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/v2/reservations").header("Authorization", "Bearer unavailable"))
        .andExpect(status().isServiceUnavailable())
        .andExpect(header().doesNotExist("WWW-Authenticate"))
        .andExpect(jsonPath("$.code").value("SERVICE_UNAVAILABLE"))
        .andExpect(jsonPath("$.authCode").value("AUTH_PROVIDER"));
    mvc.perform(get("/api/v2/offers")).andExpect(status().isOk());
  }
}

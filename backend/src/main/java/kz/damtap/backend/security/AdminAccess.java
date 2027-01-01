package kz.damtap.backend.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class AdminAccess implements kz.damtap.backend.shared.AdministrationAccess {
  private final String key;

  private final Set<String> oidcSubjects;

  AdminAccess(
      @Value("${app.admin-key:}") String key,
      @Value("${app.admin-oidc-subjects:}") String oidcSubjects) {
    this.key = key;
    this.oidcSubjects =
        Arrays.stream(oidcSubjects.split(","))
            .map(String::strip)
            .filter(subject -> !subject.isEmpty())
            .collect(Collectors.toUnmodifiableSet());
  }

  public boolean isAdministrator(String subject) {
    return oidcSubjects.contains(subject);
  }

  @Override
  public void requireSubject(@Nullable String subject) {
    if (subject == null || !isAdministrator(subject)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Требуются права администратора.");
    }
  }

  @Override
  public void require(@Nullable String supplied) {
    if (key.isBlank()) {
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "Админ-API отключено: задайте ADMIN_API_KEY.");
    }
    if (supplied == null
        || !MessageDigest.isEqual(
            key.getBytes(StandardCharsets.UTF_8), supplied.getBytes(StandardCharsets.UTF_8))) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Неверный ключ администратора.");
    }
  }
}

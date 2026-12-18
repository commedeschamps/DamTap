package kz.damtap.backend.shared;

import java.net.URI;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.web.server.ResponseStatusException;

public final class BusinessErrors {
  private BusinessErrors() {}

  @NonNull
  public static String requireCustomer(@Nullable String id) {
    if (id == null || id.isBlank() || id.length() > 200) throw customerRequired();
    return id;
  }

  public static ResponseStatusException customerRequired() {
    return error(HttpStatus.UNAUTHORIZED, "Требуется подтверждённая личность покупателя.");
  }

  public static ResponseStatusException conflict(String code, String message) {
    var failure = error(HttpStatus.CONFLICT, message);
    failure.getBody().setProperty("code", code);
    failure.setType(
        URI.create("urn:damtap:problem:" + code.toLowerCase(Locale.ROOT).replace('_', '-')));
    return failure;
  }

  public static ResponseStatusException error(HttpStatus status, @Nullable String message) {
    return new ResponseStatusException(status, message);
  }
}

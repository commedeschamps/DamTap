package kz.damtap.backend.shared;

import org.springframework.http.*;
import org.springframework.lang.Nullable;

public final class ApiProblems {
  private ApiProblems() {}

  public static ProblemDetail of(HttpStatusCode status, @Nullable String detail) {
    var problem = ProblemDetail.forStatus(status);
    if (detail != null) problem.setDetail(detail);
    var known = HttpStatus.resolve(status.value());
    problem.setProperty("code", known == null ? "HTTP_" + status.value() : known.name());
    return problem;
  }
}

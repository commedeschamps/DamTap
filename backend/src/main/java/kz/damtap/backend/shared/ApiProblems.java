package kz.damtap.backend.shared;
import org.springframework.http.*;
public final class ApiProblems {
    private ApiProblems() {}
    public static ProblemDetail of(HttpStatusCode status, String detail) {
        var problem = ProblemDetail.forStatusAndDetail(status, detail);
        var known = HttpStatus.resolve(status.value());
        problem.setProperty("code", known == null ? "HTTP_" + status.value() : known.name());
        return problem;
    }
}

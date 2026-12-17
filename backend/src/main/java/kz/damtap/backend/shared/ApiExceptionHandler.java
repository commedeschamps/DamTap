package kz.damtap.backend.shared;

import jakarta.validation.ConstraintViolationException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
public class ApiExceptionHandler {
  @ExceptionHandler(ResponseStatusException.class)
  ProblemDetail business(ResponseStatusException exception) {
    var problem = ApiProblems.of(exception.getStatusCode(), exception.getReason());
    var body = exception.getBody();
    problem.setType(body.getType());
    if (body.getProperties() != null) body.getProperties().forEach(problem::setProperty);
    return problem;
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  ProblemDetail validation(MethodArgumentNotValidException exception) {
    ProblemDetail problem = ApiProblems.of(HttpStatus.BAD_REQUEST, "Проверьте поля запроса.");
    Map<String, String> errors = new LinkedHashMap<>();
    exception
        .getBindingResult()
        .getFieldErrors()
        .forEach(error -> errors.putIfAbsent(error.getField(), error.getDefaultMessage()));
    problem.setProperty("errors", errors);
    return problem;
  }

  @ExceptionHandler({
    HttpMessageNotReadableException.class,
    MethodArgumentTypeMismatchException.class,
    ConstraintViolationException.class
  })
  ProblemDetail malformed(Exception exception) {
    return ApiProblems.of(HttpStatus.BAD_REQUEST, "Неверный формат или значение поля запроса.");
  }

  @ExceptionHandler(DataIntegrityViolationException.class)
  ProblemDetail conflict(DataIntegrityViolationException exception) {
    return ApiProblems.of(
        HttpStatus.CONFLICT, "Данные уже сохранены или изменились. Повторите запрос.");
  }

  @ExceptionHandler({PessimisticLockingFailureException.class, QueryTimeoutException.class})
  ProblemDetail locked(Exception exception) {
    return ApiProblems.of(HttpStatus.CONFLICT, "Предложение сейчас бронируют. Повторите запрос.");
  }

  @ExceptionHandler({
    org.springframework.transaction.CannotCreateTransactionException.class,
    org.springframework.dao.DataAccessResourceFailureException.class
  })
  ProblemDetail serviceUnavailable(Exception exception) {
    return ApiProblems.of(HttpStatus.SERVICE_UNAVAILABLE, "Хранилище временно недоступно.");
  }

  @ExceptionHandler(Exception.class)
  ProblemDetail unexpected(Exception exception) {
    if (exception instanceof org.springframework.web.ErrorResponse error) {
      var status = error.getStatusCode();
      return ApiProblems.of(
          status, status.is4xxClientError() ? "Запрос не поддерживается." : "Ошибка сервера.");
    }
    // Exception messages may include SQL, credentials or personal data.
    org.slf4j.LoggerFactory.getLogger(ApiExceptionHandler.class)
        .error("Unhandled request failure: {}", exception.getClass().getName());
    return ApiProblems.of(HttpStatus.INTERNAL_SERVER_ERROR, "Внутренняя ошибка сервера.");
  }
}

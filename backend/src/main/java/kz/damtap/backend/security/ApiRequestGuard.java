package kz.damtap.backend.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Semaphore;
import java.util.regex.Pattern;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.server.ResponseStatusException;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class ApiRequestGuard extends OncePerRequestFilter {
  private static final Pattern PHOTO_UPLOAD =
      Pattern.compile(
          "/api/partner/restaurants/[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}/offer-photos");
  private static final int PHOTO_LIMIT = 4 * 1024 * 1024;
  private final Semaphore photoUploads = new Semaphore(4);
  private final int bodyLimit;
  private final int adminLimit;
  private final AdminAccess admin;
  private final WriteRateLimiter limiter;
  private final ObjectMapper mapper;
  private final int publicLimit;
  private final int globalLimit;

  ApiRequestGuard(
      AdminAccess admin,
      WriteRateLimiter limiter,
      ObjectMapper mapper,
      kz.damtap.backend.config.RequestLimits limits) {
    this.bodyLimit = limits.maxBodyBytes();
    this.adminLimit = limits.adminAttemptsPerMinute();
    this.admin = admin;
    this.limiter = limiter;
    this.mapper = mapper;
    this.publicLimit = limits.publicWriteLimitPerMinute();
    this.globalLimit = limits.globalWriteLimitPerMinute();
  }

  @Override
  protected void doFilterInternal(
      @NonNull HttpServletRequest request,
      @NonNull HttpServletResponse response,
      @NonNull FilterChain chain)
      throws ServletException, IOException {
    String path = request.getServletPath();
    // MockMvc may leave servletPath empty; requestURI is safe under the default context path.
    if (path.isEmpty()) path = request.getRequestURI().substring(request.getContextPath().length());
    if (!path.startsWith("/api/")) {
      chain.doFilter(request, response);
      return;
    }
    if (path.startsWith("/api/admin/")) {
      if (!limiter.allow("admin:" + request.getRemoteAddr(), adminLimit)) {
        reject(response, HttpStatus.TOO_MANY_REQUESTS, "Слишком много запросов.");
        return;
      }
      try {
        admin.require(request.getHeader("X-Admin-Key"));
      } catch (ResponseStatusException exception) {
        reject(
            response, HttpStatus.valueOf(exception.getStatusCode().value()), exception.getReason());
        return;
      }
    }
    boolean write =
        request.getMethod().equals("POST")
            || request.getMethod().equals("PUT")
            || request.getMethod().equals("PATCH");
    if (!write) {
      chain.doFilter(request, response);
      return;
    }
    if (!path.startsWith("/api/admin/")
        && (!limiter.allow("write:" + request.getRemoteAddr(), publicLimit)
            || !limiter.allow("global-writes", globalLimit))) {
      reject(
          response,
          HttpStatus.TOO_MANY_REQUESTS,
          "Слишком много запросов. Повторите через минуту.");
      return;
    }
    boolean photo = request.getMethod().equals("POST") && PHOTO_UPLOAD.matcher(path).matches();
    if (!photo) {
      forwardBounded(request, response, chain, bodyLimit);
      return;
    }
    if (!photoUploads.tryAcquire()) {
      reject(response, HttpStatus.TOO_MANY_REQUESTS, "Загрузка фото занята. Повторите позже.");
      return;
    }
    try {
      forwardBounded(request, response, chain, PHOTO_LIMIT);
    } finally {
      photoUploads.release();
    }
  }

  private void forwardBounded(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain, int limit)
      throws IOException, ServletException {
    if (request.getContentLengthLong() > limit) {
      reject(response, HttpStatus.PAYLOAD_TOO_LARGE, "Тело запроса превышает допустимый размер.");
      return;
    }
    // Reading at most LIMIT+1 also bounds chunked requests and misleading/missing length headers.
    byte[] body = request.getInputStream().readNBytes(limit + 1);
    if (body.length > limit) {
      reject(response, HttpStatus.PAYLOAD_TOO_LARGE, "Тело запроса превышает допустимый размер.");
      return;
    }
    chain.doFilter(new BufferedRequest(request, body), response);
  }

  private void reject(HttpServletResponse response, HttpStatus status, @Nullable String detail)
      throws IOException {
    response.setStatus(status.value());
    response.setContentType("application/problem+json;charset=UTF-8");
    if (status == HttpStatus.TOO_MANY_REQUESTS) response.setHeader("Retry-After", "60");
    mapper.writeValue(
        response.getOutputStream(), kz.damtap.backend.shared.ApiProblems.of(status, detail));
  }

  private static final class BufferedRequest extends HttpServletRequestWrapper {
    private final byte[] body;

    BufferedRequest(HttpServletRequest request, byte[] body) {
      super(request);
      this.body = body;
    }

    @Override
    public int getContentLength() {
      return body.length;
    }

    @Override
    public long getContentLengthLong() {
      return body.length;
    }

    @Override
    public ServletInputStream getInputStream() {
      return new BufferedServletInputStream(body);
    }

    @Override
    public BufferedReader getReader() {
      return new BufferedReader(new InputStreamReader(getInputStream(), StandardCharsets.UTF_8));
    }
  }

  private static final class BufferedServletInputStream extends ServletInputStream {
    private final ByteArrayInputStream input;

    BufferedServletInputStream(byte[] body) {
      input = new ByteArrayInputStream(body);
    }

    @Override
    public int read() {
      return input.read();
    }

    @Override
    public int read(byte[] bytes, int offset, int length) {
      return input.read(bytes, offset, length);
    }

    @Override
    public boolean isFinished() {
      return input.available() == 0;
    }

    @Override
    public boolean isReady() {
      return true;
    }

    @Override
    public void setReadListener(ReadListener listener) {
      throw new UnsupportedOperationException("Blocking request body");
    }
  }
}

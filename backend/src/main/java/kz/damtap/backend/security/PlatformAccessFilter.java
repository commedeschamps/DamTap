package kz.damtap.backend.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import kz.damtap.backend.shared.ApiProblems;
import kz.damtap.backend.shared.DependencyMetrics;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.lang.NonNull;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

class PlatformAccessFilter extends OncePerRequestFilter {
  private final PlatformAccess access;
  private final ObjectMapper mapper;
  private final DependencyMetrics metrics;

  PlatformAccessFilter(PlatformAccess access, ObjectMapper mapper, DependencyMetrics metrics) {
    this.access = access;
    this.mapper = mapper;
    this.metrics = metrics;
  }

  @Override
  protected void doFilterInternal(
      @NonNull HttpServletRequest request,
      @NonNull HttpServletResponse response,
      @NonNull FilterChain chain)
      throws ServletException, IOException {
    if (SecurityContextHolder.getContext().getAuthentication()
        instanceof JwtAuthenticationToken jwt) {
      boolean allowed;
      try {
        allowed = access.allows(jwt.getToken().getSubject());
      } catch (DataAccessException unavailable) {
        metrics.databaseUnavailable();
        problem(response, HttpStatus.SERVICE_UNAVAILABLE, "Хранилище временно недоступно.");
        return;
      }
      if (!allowed) {
        problem(response, HttpStatus.FORBIDDEN, "Доступ к DamTap приостановлен.");
        return;
      }
    }
    chain.doFilter(request, response);
  }

  private void problem(HttpServletResponse response, HttpStatus status, String detail)
      throws IOException {
    response.setStatus(status.value());
    response.setContentType("application/problem+json;charset=UTF-8");
    mapper.writeValue(response.getOutputStream(), ApiProblems.of(status, detail));
  }
}

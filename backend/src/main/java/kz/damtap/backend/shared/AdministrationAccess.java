package kz.damtap.backend.shared;

import org.springframework.lang.Nullable;

/** Platform authority supplied by the security configuration. */
public interface AdministrationAccess {
  void requireSubject(@Nullable String subject);

  void require(@Nullable String key);
}

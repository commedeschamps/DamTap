package kz.damtap.backend.security;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "platform_accounts")
class PlatformAccount {
  @Id UUID id;

  @Column(nullable = false, unique = true, length = 200)
  String subject;

  @Column(nullable = false)
  Instant createdAt;

  @Column(nullable = false)
  boolean suspended;

  protected PlatformAccount() {}
}

package kz.damtap.backend.partner;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import kz.damtap.backend.partner.PartnerModels.PartnerInput;
import org.springframework.lang.Nullable;

@Entity
@Table(name = "partner_applications")
public class PartnerApplication {
  @Id private UUID id;

  @Column(nullable = false, length = 100)
  private String venue;

  @Column(nullable = false, length = 254)
  private String email;

  @Column(nullable = false)
  private Instant createdAt;

  @Column(name = "email_key", length = 254, unique = true)
  @Nullable
  private String emailKey; // Nullable so existing rows need no destructive backfill.

  @Column(name = "applicant_id", length = 200, unique = true)
  @Nullable
  private String applicantId; // One application per verified identity; nullable for legacy rows.

  @Column(length = 1000)
  @Nullable
  private String rejectedReason;

  @Nullable
  String rejectedReason() {
    return rejectedReason;
  }

  void reject(String reason) {
    rejectedReason = reason;
  }

  protected PartnerApplication() {}

  public PartnerApplication(PartnerInput input, Instant now, String applicantId) {
    id = UUID.randomUUID();
    this.applicantId = applicantId;
    venue = input.venue().strip();
    email = input.email().strip().toLowerCase(Locale.ROOT);
    emailKey = email;
    createdAt = now;
  }

  public UUID id() {
    return id;
  }

  public String venue() {
    return venue;
  }

  public String email() {
    return email;
  }

  public Instant createdAt() {
    return createdAt;
  }

  @Nullable
  public String emailKey() {
    return emailKey;
  }

  @Nullable
  public String applicantId() {
    return applicantId;
  }
}

package kz.damtap.backend.restaurant;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import org.springframework.lang.Nullable;

public final class RestaurantModels {
  private RestaurantModels() {}

  public record RestaurantView(UUID id, String name, String role) {}

  public record MemberInput(@NotBlank @Size(max = 200) String subject) {}

  public record MemberView(String subject, String role) {}

  @Embeddable
  public record Hours(
      @NotNull @Min(1) @Max(7) @Column(nullable = false) Integer dayOfWeek,
      @NotNull @Column(nullable = false) LocalTime opensAt,
      @NotNull @Column(nullable = false) LocalTime closesAt) {}

  public record LocationInput(
      @NotBlank @Size(max = 120) String name,
      @NotBlank @Size(max = 100) String district,
      @NotBlank @Size(max = 240) String address,
      @DecimalMin("-90") @DecimalMax("90") @Nullable Double latitude,
      @DecimalMin("-180") @DecimalMax("180") @Nullable Double longitude,
      @NotEmpty @Size(max = 7) List<@NotNull @Valid Hours> hours) {
    public LocationInput {
      // Leave invalid lists intact for Bean Validation.
      hours = hours == null ? null : Collections.unmodifiableList(new ArrayList<>(hours));
    }
  }

  public record LocationView(
      UUID id,
      String name,
      String district,
      String address,
      @Nullable Double latitude,
      @Nullable Double longitude,
      List<Hours> hours) {
    public LocationView {
      hours = List.copyOf(hours);
    }
  }
}

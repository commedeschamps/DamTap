package kz.damtap.backend.customer;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Set;

final class CustomerModels {
  static final String OFFER_ID = "[a-zA-Z0-9_-]{1,36}";
  private static final String CATEGORY = "ready|bakery|fruits|dairy|meat|groceries|drinks|desserts";

  private CustomerModels() {}

  record Preferences(
      @NotNull @Pattern(regexp = "ru|kk|en") String language,
      @NotNull Boolean pickupReminders,
      @NotNull Boolean newOfferNotifications,
      @NotNull @Size(max = 8) Set<@NotNull @Pattern(regexp = CATEGORY) String> categories) {
    static Preferences defaults() {
      return new Preferences("ru", true, false, Set.of());
    }
  }

  record Favorite(@NotNull @Pattern(regexp = OFFER_ID) String id, @NotNull Boolean selected) {}

  record FavoriteImport(
      @NotNull @Size(max = 50) List<@NotNull @Pattern(regexp = OFFER_ID) String> ids) {}

  record Profile(Preferences preferences, List<String> favorites) {}
}

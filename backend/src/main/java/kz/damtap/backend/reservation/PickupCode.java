package kz.damtap.backend.reservation;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import org.springframework.lang.Nullable;

final class PickupCode {
  private static final SecureRandom RANDOM = new SecureRandom();

  private PickupCode() {}

  static String generate() {
    byte[] entropy = new byte[16];
    RANDOM.nextBytes(entropy);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(entropy);
  }

  static String hash(String value) {
    try {
      return HexFormat.of()
          .formatHex(
              MessageDigest.getInstance("SHA-256")
                  .digest(value.getBytes(StandardCharsets.US_ASCII)));
    } catch (NoSuchAlgorithmException failure) {
      throw new IllegalStateException("SHA-256 unavailable", failure);
    }
  }

  static boolean matches(@Nullable String hash, String code) {
    return hash != null
        && MessageDigest.isEqual(
            hash.getBytes(StandardCharsets.US_ASCII),
            hash(code).getBytes(StandardCharsets.US_ASCII));
  }
}

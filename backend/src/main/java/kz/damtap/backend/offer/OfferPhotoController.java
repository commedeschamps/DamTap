package kz.damtap.backend.offer;

import static kz.damtap.backend.security.CustomerSecurity.requireSubject;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
class OfferPhotoController {
  static final String PARTNER_PATH = "/api/partner/restaurants/{restaurant}/offer-photos";
  private final OfferPhotos photos;

  OfferPhotoController(OfferPhotos photos) {
    this.photos = photos;
  }

  @PostMapping(
      path = PARTNER_PATH,
      consumes = {"image/jpeg", "image/png"})
  ResponseEntity<Map<String, String>> upload(
      @PathVariable UUID restaurant,
      @AuthenticationPrincipal @Nullable Jwt jwt,
      @RequestBody byte[] bytes) {
    String image = photos.upload(restaurant, requireSubject(jwt), bytes);
    return ResponseEntity.status(201)
        .cacheControl(CacheControl.noStore())
        .body(Map.of("image", image));
  }

  @GetMapping(path = PARTNER_PATH + "/{id}.jpg", produces = MediaType.IMAGE_JPEG_VALUE)
  ResponseEntity<byte[]> preview(
      @PathVariable UUID restaurant,
      @PathVariable UUID id,
      @AuthenticationPrincipal @Nullable Jwt jwt) {
    return jpeg(photos.preview(restaurant, requireSubject(jwt), id), CacheControl.noStore());
  }

  @GetMapping(path = OfferPhotos.PREFIX + "{id}.jpg", produces = MediaType.IMAGE_JPEG_VALUE)
  ResponseEntity<byte[]> publicPhoto(@PathVariable UUID id) {
    return jpeg(photos.publicPhoto(id), CacheControl.maxAge(Duration.ofMinutes(15)).cachePublic());
  }

  private static ResponseEntity<byte[]> jpeg(byte[] data, CacheControl cache) {
    return ResponseEntity.ok()
        .cacheControl(cache)
        .header("X-Content-Type-Options", "nosniff")
        .contentType(MediaType.IMAGE_JPEG)
        .body(data);
  }
}

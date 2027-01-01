package kz.damtap.backend.offer;

import static kz.damtap.backend.shared.BusinessErrors.error;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import kz.damtap.backend.restaurant.RestaurantService;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
@EnableScheduling
public class OfferPhotos {
  static final String PREFIX = "/api/offer-photos/";
  static final String UUID_PATTERN = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
  static final String PATH = PREFIX + UUID_PATTERN + "[.]jpg";
  static final String STATIC_PATH =
      "/images/(?:food/)?[a-zA-Z0-9_-][a-zA-Z0-9._-]*[.](webp|png|jpe?g)";
  private static final Pattern PHOTO_PATH = Pattern.compile(PATH);
  private static final Duration GRACE = Duration.ofHours(24);

  private final OfferPhotoRepository photos;
  private final OfferRepository offers;
  private final PhotoStorage storage;
  private final RestaurantService restaurants;
  private final TransactionTemplate transactions;
  private final Clock clock;

  OfferPhotos(
      OfferPhotoRepository photos,
      OfferRepository offers,
      PhotoStorage storage,
      RestaurantService restaurants,
      TransactionTemplate transactions,
      Clock clock) {
    this.photos = photos;
    this.offers = offers;
    this.storage = storage;
    this.restaurants = restaurants;
    this.transactions = transactions;
    this.clock = clock;
  }

  String upload(UUID restaurant, String subject, byte[] bytes) {
    restaurants.requireMember(restaurant, subject);
    byte[] jpeg = PhotoNormalizer.normalize(bytes);
    UUID id = UUID.randomUUID();
    // Commit the cleanup record first. Even a crash after writing the object leaves a candidate.
    transactions.executeWithoutResult(
        status -> {
          restaurants.lockMember(restaurant, subject);
          photos.save(new OfferPhoto(id, restaurant, clock.instant()));
        });
    transactions.executeWithoutResult(
        status -> {
          restaurants.lockMember(restaurant, subject);
          var photo = photos.lockById(id).orElseThrow(OfferPhotos::missing);
          objectOperation(
              () -> {
                storage.put(photo.key(), jpeg);
                return null;
              });
          photo.markReady();
        });
    return path(id);
  }

  void requireAttachable(UUID restaurant, String image) {
    if (!PHOTO_PATH.matcher(image).matches()) return;
    UUID id = UUID.fromString(image.substring(PREFIX.length(), image.length() - 4));
    requireOwned(restaurant, () -> photos.lockById(id).orElseThrow(OfferPhotos::missing));
  }

  byte[] preview(UUID restaurant, String subject, UUID id) {
    restaurants.requireMember(restaurant, subject);
    return read(requireOwned(restaurant, () -> load(id)));
  }

  byte[] publicPhoto(UUID id) {
    var photo = load(id);
    if (!offers.hasPublicPhoto(photo.restaurantId(), path(id))) throw missing();
    return read(photo);
  }

  @Scheduled(initialDelayString = "PT1H", fixedDelayString = "PT1H")
  public void cleanup() {
    var cutoff = clock.instant().minus(GRACE);
    for (String candidate : photos.unused(cutoff, PageRequest.of(0, 100))) {
      UUID id = UUID.fromString(candidate);
      try {
        transactions.executeWithoutResult(
            status ->
                photos
                    .lockById(id)
                    .ifPresent(
                        photo -> {
                          if (photo.createdAt().isBefore(cutoff)
                              && !offers.existsByImage(path(id))) {
                            objectOperation(
                                () -> {
                                  storage.delete(photo.key());
                                  return null;
                                });
                            photos.delete(photo);
                          }
                        }));
      } catch (RuntimeException failure) {
        LoggerFactory.getLogger(OfferPhotos.class).warn("Unused offer photo cleanup will retry");
      }
    }
  }

  private OfferPhoto load(UUID id) {
    return photos.findById(id).filter(OfferPhoto::ready).orElseThrow(OfferPhotos::missing);
  }

  private static OfferPhoto requireOwned(UUID restaurant, Supplier<OfferPhoto> lookup) {
    var photo = lookup.get();
    if (!photo.ready() || !restaurant.equals(photo.restaurantId())) throw missing();
    return photo;
  }

  private byte[] read(OfferPhoto photo) {
    byte[] data = objectOperation(() -> storage.read(photo.key()));
    if (data.length == 0 || data.length > PhotoNormalizer.MAX_BYTES) {
      throw error(HttpStatus.SERVICE_UNAVAILABLE, "Фото временно недоступно.");
    }
    return data;
  }

  private static <T> T objectOperation(StorageOperation<T> operation) {
    try {
      return operation.run();
    } catch (IOException failure) {
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "Хранилище фото временно недоступно.", failure);
    }
  }

  @FunctionalInterface
  private interface StorageOperation<T> {
    T run() throws IOException;
  }

  private static String path(UUID id) {
    return PREFIX + id + ".jpg";
  }

  private static ResponseStatusException missing() {
    return error(HttpStatus.NOT_FOUND, "Фото не найдено.");
  }
}

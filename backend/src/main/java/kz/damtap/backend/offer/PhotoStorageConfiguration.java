package kz.damtap.backend.offer;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Duration;
import java.util.Objects;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class PhotoStorageConfiguration {
  @Bean
  PhotoStorage photoStorage(
      @Value("${app.photos.storage:local}") String driver,
      @Value("${app.photos.directory:./data/offer-photos}") String directory,
      @Value("${app.photos.object-origin:}") String origin,
      @Value("${app.photos.object-bucket:}") String bucket,
      @Value("${app.photos.object-token:}") String token) {
    return switch (driver) {
      case "local" -> new Local(Path.of(directory).toAbsolutePath());
      case "supabase" -> new Supabase(URI.create(origin), bucket, token);
      default -> throw new IllegalArgumentException("Unknown offer photo storage driver");
    };
  }

  private record Local(Path directory) implements PhotoStorage {
    @Override
    public void put(String key, byte[] jpeg) throws IOException {
      var file = directory.resolve(key);
      Files.createDirectories(Objects.requireNonNull(file.getParent()));
      Files.write(file, jpeg, StandardOpenOption.CREATE_NEW);
    }

    @Override
    public byte[] read(String key) throws IOException {
      try (var input = Files.newInputStream(directory.resolve(key))) {
        return input.readNBytes(PhotoNormalizer.MAX_BYTES + 1);
      }
    }

    @Override
    public void delete(String key) throws IOException {
      Files.deleteIfExists(directory.resolve(key));
    }
  }

  private static final class Supabase implements PhotoStorage {
    private final HttpClient client =
        HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    private final URI origin;
    private final String bucket;
    private final String token;

    Supabase(URI origin, String bucket, String token) {
      if (!"https".equals(origin.getScheme())
          || origin.getHost() == null
          || origin.getUserInfo() != null
          || origin.getQuery() != null
          || origin.getFragment() != null
          || !origin.getPath().matches("/?")
          || !bucket.matches("[a-z0-9][a-z0-9_-]{0,62}")
          || token.isBlank()) {
        throw new IllegalArgumentException("Invalid object storage configuration");
      }
      this.origin = origin;
      this.bucket = bucket;
      this.token = token;
    }

    @Override
    public void put(String key, byte[] jpeg) throws IOException {
      var request =
          request("/object/", key)
              .header("Content-Type", "image/jpeg")
              .POST(BodyPublishers.ofByteArray(jpeg))
              .build();
      send(request, false);
    }

    @Override
    public byte[] read(String key) throws IOException {
      return send(request("/object/authenticated/", key).GET().build(), false);
    }

    @Override
    public void delete(String key) throws IOException {
      send(request("/object/", key).DELETE().build(), true);
    }

    private HttpRequest.Builder request(String path, String key) {
      return HttpRequest.newBuilder(origin.resolve("/storage/v1" + path + bucket + "/" + key))
          .timeout(Duration.ofSeconds(6))
          .header("Authorization", "Bearer " + token)
          .header("apikey", token);
    }

    private byte[] send(HttpRequest request, boolean allowMissing) throws IOException {
      try {
        var response = client.send(request, BodyHandlers.ofByteArray());
        int status = response.statusCode();
        if (status / 100 != 2 && !(allowMissing && status == 404)) {
          throw new IOException("Object storage request failed");
        }
        return response.body();
      } catch (InterruptedException interrupted) {
        Thread.currentThread().interrupt();
        throw new IOException("Object storage request interrupted", interrupted);
      }
    }
  }
}

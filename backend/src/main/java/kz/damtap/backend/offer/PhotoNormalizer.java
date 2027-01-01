package kz.damtap.backend.offer;

import static kz.damtap.backend.shared.BusinessErrors.error;

import java.awt.Color;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

final class PhotoNormalizer {
  static final int MAX_BYTES = 4 * 1024 * 1024;
  private static final int MAX_PIXELS = 20_000_000;
  private static final int OUTPUT_EDGE = 1600;

  private static final String INVALID_IMAGE =
      "Не удалось прочитать фото. Выберите файл JPEG или PNG.";

  private PhotoNormalizer() {}

  static byte[] normalize(byte[] bytes) {
    if (bytes.length > MAX_BYTES) {
      throw error(HttpStatus.PAYLOAD_TOO_LARGE, "Фото должно занимать не больше 4 МБ.");
    }
    try (var input = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
      var readers = ImageIO.getImageReaders(input);
      if (!readers.hasNext()) throw invalid();
      var reader = readers.next();
      try {
        var format = reader.getFormatName();
        if (!"png".equals(format) && !"JPEG".equals(format)) throw invalid();
        reader.setInput(input, true, true);
        int width = reader.getWidth(0);
        int height = reader.getHeight(0);
        requireSupportedSize(width, height);
        var parameters = reader.getDefaultReadParam();
        int sampling = Math.max(1, Math.max(width, height) / OUTPUT_EDGE);
        parameters.setSourceSubsampling(sampling, sampling, 0, 0);
        return encode(scale(reader.read(0, parameters)));
      } finally {
        reader.dispose();
      }
    } catch (IOException | IllegalArgumentException failure) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, INVALID_IMAGE, failure);
    }
  }

  private static void requireSupportedSize(int width, int height) {
    if (width < 1
        || height < 1
        || (long) width * height > MAX_PIXELS
        || Math.max(width, height) > 8000) {
      throw error(
          HttpStatus.BAD_REQUEST,
          "Размер фото превышает 20 мегапикселей или 8000 пикселей по стороне.");
    }
  }

  private static BufferedImage scale(BufferedImage source) {
    double ratio =
        Math.min(1d, (double) OUTPUT_EDGE / Math.max(source.getWidth(), source.getHeight()));
    int width = Math.max(1, (int) Math.round(source.getWidth() * ratio));
    int height = Math.max(1, (int) Math.round(source.getHeight() * ratio));
    var result = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
    var graphics = result.createGraphics();
    try {
      graphics.setRenderingHint(
          RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
      graphics.drawImage(source, 0, 0, width, height, Color.WHITE, null);
    } finally {
      graphics.dispose();
    }
    return result;
  }

  private static byte[] encode(BufferedImage image) throws IOException {
    var bytes = new ByteArrayOutputStream();
    var writer = ImageIO.getImageWritersByFormatName("JPEG").next();
    try (var output = new MemoryCacheImageOutputStream(bytes)) {
      writer.setOutput(output);
      var parameters = writer.getDefaultWriteParam();
      parameters.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
      parameters.setCompressionQuality(0.84f);
      writer.write(null, new javax.imageio.IIOImage(image, null, null), parameters);
    } finally {
      writer.dispose();
    }
    return bytes.toByteArray();
  }

  private static ResponseStatusException invalid() {
    return error(HttpStatus.BAD_REQUEST, INVALID_IMAGE);
  }
}

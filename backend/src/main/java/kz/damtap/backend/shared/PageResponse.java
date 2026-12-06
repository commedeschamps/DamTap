package kz.damtap.backend.shared;

import java.util.List;

public record PageResponse<T>(List<T> items, int page, int size, long totalElements) {
  public PageResponse {
    items = List.copyOf(items);
  }
}

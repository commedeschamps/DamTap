package kz.damtap.backend.offer;

import java.util.List;
import org.springframework.lang.Nullable;

/** Additional public catalogue predicates; applied before both counting and paging. */
public record CatalogueFilters(
    String district,
    int minPrice,
    int maxPrice,
    boolean soon,
    boolean availableNow,
    List<String> ids,
    boolean includeUnavailable,
    @Nullable GeoPoint origin,
    int radiusKm) {
  public CatalogueFilters {
    ids = List.copyOf(ids);
  }

  CatalogueFilters withoutPrice() {
    return new CatalogueFilters(
        district, 0, 1_000_000, soon, availableNow, ids, includeUnavailable, origin, radiusKm);
  }

  CatalogueFilters withoutLocation() {
    return new CatalogueFilters(
        district, minPrice, maxPrice, soon, availableNow, ids, includeUnavailable, null, radiusKm);
  }

  static CatalogueFilters defaults() {
    return new CatalogueFilters("", 0, 1_000_000, false, false, List.of(), false, null, 3);
  }
}

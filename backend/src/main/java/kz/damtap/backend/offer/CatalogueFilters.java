package kz.damtap.backend.offer;

import java.util.List;

/** Additional public catalogue predicates; applied before both counting and paging. */
public record CatalogueFilters(
    String district, int maxPrice, boolean soon, List<String> ids, boolean includeUnavailable) {
  public CatalogueFilters {
    ids = List.copyOf(ids);
  }

  static CatalogueFilters defaults() {
    return new CatalogueFilters("", 1_000_000, false, List.of(), false);
  }
}

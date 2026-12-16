import { queryString } from "../../../shared/api/client";
import { normalizePriceRange, type CatalogueFilters } from "../model/filters";

export type CatalogueQuery = CatalogueFilters & { page: number };
export function catalogueQuery(
  filters: CatalogueQuery,
  ids: string[] = [],
  size = 12,
): string {
  const price = normalizePriceRange(filters.min ?? 0, filters.max);
  return queryString({
    q: filters.q.slice(0, 200),
    category: filters.category,
    district: filters.district.slice(0, 100),
    minPrice: price.min,
    maxPrice: price.max,
    sort: filters.sort,
    nearby: filters.nearby ?? false,
    radiusKm: [1, 3, 5].includes(filters.radius) ? filters.radius : 3,
    soon: filters.soon,
    availableNow: filters.now ?? false,
    page: Math.max(0, Math.min(100000, filters.page)),
    size,
    ids: filters.favorites ? ids.join(",") || "__no_favorites__" : undefined,
  });
}

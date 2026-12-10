import { queryString } from "../../../shared/api/client";
import type { CatalogueFilters } from "../model/filters";
export type CatalogueQuery = CatalogueFilters & { page: number };
export function catalogueQuery(filters: CatalogueQuery, ids: string[] = [], size = 20): string {
  return queryString({ q: filters.q.slice(0, 200), category: filters.category, district: filters.district.slice(0, 100), maxPrice: filters.max === 3000 ? 1_000_000 : Math.max(0, Math.min(1_000_000, filters.max)), sort: filters.sort,
    soon: filters.soon, page: Math.max(0, Math.min(100000, filters.page)), size, ids: filters.favorites ? ids.join(",") || "__no_favorites__" : undefined });
}
